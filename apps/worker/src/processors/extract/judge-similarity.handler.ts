import type { SimilarityJudge } from '@pintell/ai';
import { type ProfileRecord, SIMILARITY_DAILY_LIMIT } from '@pintell/contracts';
import {
  m3Rules,
  MAX_SIMILARITY_CANDIDATES,
  SIMILARITY_FIELDS,
  similarityCandidates,
} from '@pintell/domain/compliance';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { similarityCall } from './call-estimate.js';
import { type JudgementWrite, SimilarityStore } from './similarity-store.js';
import { type CapReached, SpendGuard } from './spend-cap.js';

/** `SimilarityJudge | null`: null without a model key. */
export const SIMILARITY_JUDGE = Symbol('SimilarityJudge');

/**
 * What the model reads of a project: its subject, never its amounts (code
 * decided those). The same fields key the judgement, so a change to any of
 * them asks again.
 */
export function describeRecord(record: ProfileRecord): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const key of SIMILARITY_FIELDS) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() !== '') {
      fields[key] = value;
    } else if (Array.isArray(value) && value.length > 0) {
      fields[key] = value.join(', ');
    }
  }
  return fields;
}

function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * The AI similarity check (M3 §4.3), asked for by one organization for one
 * tender: for each criterion left open only because codes and words cannot
 * tell whether a project is the similar work, the model says yes or no per
 * project. A record judged before for that criterion is not asked again; the
 * organization's daily allowance and the extraction spend ceiling both stop
 * it early. Scores are recomputed once anything new was judged.
 */
@Injectable()
export class JudgeSimilarityHandler {
  constructor(
    private readonly store: SimilarityStore,
    @Inject(SIMILARITY_JUDGE) private readonly judge: SimilarityJudge | null,
    private readonly spend: SpendGuard,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'judge-similarity'>, context: JobContext): Promise<JobResult> {
    const { organizationId, noticeId } = payload;
    const now = this.clock.now();
    if (this.judge === null) {
      return { skipped: 'no model configured' };
    }
    if ((await this.spend.reached(['L2'], now)) !== null) {
      return { skipped: 'the AI spend ceiling is reached' };
    }
    const [criteria, capability, publishedOn] = await Promise.all([
      this.store.criteria(noticeId, organizationId),
      this.store.capability(organizationId),
      this.store.publishedOn(noticeId),
    ]);
    if (capability === null || criteria.length === 0) {
      return { skipped: 'nothing to judge' };
    }
    // Without rates a record in another currency is simply not offered; the
    // question for it stays open rather than being guessed.
    const rules = { fx: null, ...m3Rules(publishedOn, now) };
    const judged = await this.store.judged(
      organizationId,
      criteria.map((criterion) => criterion.criterionId),
    );
    let allowance =
      SIMILARITY_DAILY_LIMIT -
      (await this.store.criteriaJudgedSince(organizationId, startOfUtcDay(now)));
    const written: JudgementWrite[] = [];
    let failures = 0;
    // Grown before each call, so the ceiling is checked against what every job holds.
    const hold = this.spend.open('similarity');
    let cap: CapReached | null = null;
    try {
      for (const criterion of criteria) {
        // Judged records drop out first, so a long list moves forward call by call.
        const candidates = similarityCandidates(criterion.expression, capability, rules)
          .filter((candidate) => !judged.has(`${criterion.criterionId}|${candidate.fingerprint}`))
          .slice(0, MAX_SIMILARITY_CANDIDATES);
        if (candidates.length === 0) {
          continue;
        }
        if (allowance <= 0) {
          break;
        }
        const request = {
          criterion: `${criterion.label}\n"${criterion.evidenceQuote}"`,
          records: candidates.map((candidate) => ({
            id: candidate.fingerprint,
            fields: describeRecord(candidate.record),
          })),
        };
        cap = await hold.cover([similarityCall(JSON.stringify(request).length)]);
        if (cap !== null) {
          break;
        }
        const result = await this.judge.judge(request, { signal: context.signal });
        allowance -= 1;
        if (!result.ok) {
          failures += 1;
          this.spend.noteFailure(`${result.reason}: ${result.message}`, this.clock.now());
          continue;
        }
        const rows = result.value.map((judgement) => ({
          organizationId,
          criterionId: criterion.criterionId,
          recordFingerprint: judgement.id,
          similar: judgement.similar,
          reason: judgement.reason,
          model: result.meta.model,
          promptVersion: result.meta.promptVersion,
        }));
        await this.store.save(rows);
        written.push(...rows);
      }
    } finally {
      // The call recorder books each call's cost in `ai_calls` beside it; the hold has done its part.
      await this.spend.release(hold);
      // Also when a later call throws (a cancelled job): what was saved shows up in the scores.
      if (written.length > 0) {
        await this.jobs.enqueue('maintenance', 'recompute-scores', { organizationId });
      }
    }
    return {
      judged: written.length,
      similar: written.filter((row) => row.similar).length,
      failures,
      ...(cap === null ? {} : { spendCap: cap }),
    };
  }
}
