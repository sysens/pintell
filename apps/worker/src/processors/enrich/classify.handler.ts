import type { ClaudeClient } from '@pintell/ai';
import {
  classifyTender,
  CLASSIFY_RULE_THRESHOLD,
  shouldEscalateClassification,
} from '@pintell/ai/enrichment';
import {
  type CategoryGuess,
  classifyCategory,
  htmlToText,
  rulesMayOverwrite,
  shouldApplyRulesGuess,
} from '@pintell/domain/tenders';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { CacheTags } from '../../infra/cache-tags.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import {
  type CategoryDecision,
  categoryColumns,
  decisionFromGuess,
} from '../shared/category-block.js';
import { focusScope } from '../shared/focus.js';
import { type ClassifiableNotice, ClassifyStore } from './classify-store.js';

/** How one notice was settled. */
export type ClassifyVerdict = 'protected' | 'unchanged' | 'rules' | 'ai' | 'ai_failed';

/** The rules' view of a stored notice. */
export function rulesGuess(notice: ClassifiableNotice, noticeText: string): CategoryGuess {
  return classifyCategory({
    description: notice.title,
    projectName: notice.projectName,
    noticeText,
    procurementMethodCode: notice.procurementMethodCode,
    procurementGroup: notice.procurementGroup,
  });
}

/**
 * Pure: what the rules would write, or null to leave the row alone — a
 * protected label (`manual`, `ai`, `agent`), a regression to `unknown`, or
 * the same answer already stored. A row nothing ever decided that the rules
 * still cannot place is written as `unknown` anyway: the timestamp records
 * that the rules looked, so the sweep moves on to other notices.
 */
export function rulesDecision(
  notice: ClassifiableNotice,
  guess: CategoryGuess,
): CategoryDecision | null {
  if (guess.category === 'unknown') {
    return notice.categorySource === null ? decisionFromGuess(guess) : null;
  }
  if (!shouldApplyRulesGuess(notice.categorySource, guess)) {
    return null;
  }
  const same =
    notice.categorySource === 'rules' &&
    notice.category === guess.category &&
    notice.categoryConfidence === guess.confidence;
  return same ? null : decisionFromGuess(guess);
}

/**
 * Tender direction (L-10..L-12): deterministic rules first, the model only
 * for what the rules cannot settle, and only when AI_CLASSIFY_ENABLED says so
 * — a key present for extraction is not consent to classify the archive.
 * The model is only asked about the focus feed (legacy `.focus()`), never on
 * a rules-only run or a reclassification after a keyword change. Labels a
 * person or a paid model set are never touched here.
 *
 * A walk over the archive or a reclassification runs as a chain of batches in
 * id order: with `continueUntilDone`, a full batch queues the next one.
 */
@Injectable()
export class ClassifyHandler {
  constructor(
    private readonly store: ClassifyStore,
    private readonly cache: CacheTags,
    private readonly clock: Clock,
    private readonly jobs: JobProducer,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient | null,
  ) {}

  async handle(payload: JobPayload<'classify'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const { members } = focusScope(this.settings.features);
    const aiEnabled =
      this.settings.features.aiClassify &&
      this.claude !== null &&
      !payload.rulesOnly &&
      payload.scope !== 'reclassify';
    // A row the rules re-read unchanged keeps its timestamp, so only id order
    // lets repeated archive or reclassify batches advance.
    const keyset =
      payload.scope !== 'pending' || payload.continueUntilDone || payload.afterId !== undefined;
    const notices =
      payload.noticeIds === undefined
        ? await this.store.select({
            scope: payload.scope,
            limit: payload.limit,
            now,
            members,
            aiEnabled,
            threshold: CLASSIFY_RULE_THRESHOLD,
            afterId: payload.afterId ?? null,
            keyset,
          })
        : await this.store.byIds(payload.noticeIds, now, members);
    const counts: Record<ClassifyVerdict, number> = {
      protected: 0,
      unchanged: 0,
      rules: 0,
      ai: 0,
      ai_failed: 0,
    };
    let costUsd = 0;
    const changed: string[] = [];
    for (const notice of notices) {
      const outcome = await this.#classify(notice, aiEnabled && notice.inFocusFeed, now, context);
      counts[outcome.verdict] += 1;
      costUsd += outcome.costUsd;
      if (
        outcome.verdict === 'rules' ||
        outcome.verdict === 'ai' ||
        outcome.verdict === 'ai_failed'
      ) {
        changed.push(notice.id);
      }
    }
    if (counts.rules + counts.ai > 0) {
      await this.cache.bump('tenders');
    }
    // Indexed chunks carry the direction as a filter column; a new label must
    // reach them without re-embedding anything.
    const stamped = changed.length > 0 ? await this.store.stampClassification(changed) : 0;
    const last = notices.at(-1);
    const continued =
      payload.noticeIds === undefined &&
      payload.continueUntilDone &&
      notices.length === payload.limit &&
      last !== undefined;
    if (continued) {
      await this.jobs.enqueue(
        'enrich',
        'classify',
        {
          scope: payload.scope,
          limit: payload.limit,
          rulesOnly: payload.rulesOnly,
          continueUntilDone: true,
          afterId: last.id,
        },
        { requestId: context.requestId },
      );
    }
    return {
      scope: payload.noticeIds === undefined ? payload.scope : 'selected',
      examined: notices.length,
      ...counts,
      costUsd: Math.round(costUsd * 1e6) / 1e6,
      chunksStamped: stamped,
      continued,
      lastId: last?.id ?? null,
    };
  }

  async #classify(
    notice: ClassifiableNotice,
    aiAllowed: boolean,
    now: Date,
    context: JobContext,
  ): Promise<{ readonly verdict: ClassifyVerdict; readonly costUsd: number }> {
    if (!rulesMayOverwrite(notice.categorySource)) {
      return { verdict: 'protected', costUsd: 0 };
    }
    const noticeText = htmlToText(notice.bodyHtml);
    const guess = rulesGuess(notice, noticeText);
    const escalation = shouldEscalateClassification({
      enabled: aiAllowed,
      ruleConfidence: guess.confidence,
      currentSource: notice.categorySource,
      force: false,
    });
    const consulting = {
      description: notice.title,
      projectName: notice.projectName,
      noticeText,
      procurementMethodCode: notice.procurementMethodCode,
      procurementMethodName: notice.procurementMethodName,
    };
    if (escalation.escalate && this.claude !== null) {
      const answer = await classifyTender(
        this.claude,
        {
          noticeType: notice.noticeType,
          title: notice.title,
          projectName: notice.projectName,
          procurementMethod: notice.procurementMethodName ?? notice.procurementMethodCode,
          country: notice.country,
          bodyText: noticeText,
        },
        { signal: context.signal },
      );
      const costUsd = answer.meta?.costUsd ?? 0;
      if (answer.ok) {
        const decision: CategoryDecision = {
          category: answer.value.category,
          source: 'ai',
          confidence: answer.value.confidence,
          rationale: answer.value.rationale,
        };
        const saved = await this.store.save(notice.id, categoryColumns(decision, consulting, now));
        return { verdict: saved ? 'ai' : 'protected', costUsd };
      }
      context.log.warn(
        { noticeId: notice.id, reason: answer.reason },
        'AI classification failed; keeping rules',
      );
      // The rules result is written even when unchanged, so the row's
      // timestamp moves and the next sweep rotates to other notices.
      const fallback = shouldApplyRulesGuess(notice.categorySource, guess)
        ? decisionFromGuess(guess)
        : null;
      if (fallback !== null) {
        await this.store.save(notice.id, categoryColumns(fallback, consulting, now));
      }
      return { verdict: 'ai_failed', costUsd };
    }
    const decision = rulesDecision(notice, guess);
    if (decision === null) {
      return { verdict: 'unchanged', costUsd: 0 };
    }
    const saved = await this.store.save(notice.id, categoryColumns(decision, consulting, now));
    return { verdict: saved ? 'rules' : 'protected', costUsd: 0 };
  }
}
