import {
  EVIDENCE_PROMPT_VERSION,
  type EvidenceReader,
  renderProfile,
  totalInputTokens,
} from '@pintell/ai';
import type { ErrorCode, StoredExpertEvidence } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';

import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { evidenceCall } from './call-estimate.js';
import { EvidenceStore } from './evidence-store.js';
import { ExpertSearchStore } from './expert-search-store.js';
import { type CapReached, SpendGuard } from './spend-cap.js';
import { UploadQuota } from './upload-quota.js';

/** `EvidenceReader | null`: null without a model key. */
export const EVIDENCE_READER = Symbol('EvidenceReader');

/** Profiles read at once: a position's ten candidates take a few rounds, not ten waits. */
const AT_ONCE = 3;

/**
 * The evidence check of one position of an expert search, asked for by its
 * organization: for each candidate shown, the model reads the profile and
 * says what it shows of every requirement, quoting it (`EvidenceReader`; a
 * claim whose quote is not in the profile is not kept). A candidate already
 * checked for this wording of the requirements is not read again.
 *
 * Charged to the organization's monthly token budget, like any model work
 * done on its behalf, and held against the extraction spend ceiling. However
 * it ends, the position stops showing as under way; when nothing could be
 * read, it shows why for a while.
 */
@Injectable()
export class CheckExpertEvidenceHandler {
  constructor(
    private readonly searches: ExpertSearchStore,
    private readonly store: EvidenceStore,
    @Inject(EVIDENCE_READER) private readonly reader: EvidenceReader | null,
    private readonly quota: UploadQuota,
    private readonly spend: SpendGuard,
    private readonly clock: Clock,
  ) {}

  async handle(
    payload: JobPayload<'check-expert-evidence'>,
    context: JobContext,
  ): Promise<JobResult> {
    const run = { searchId: payload.searchId, positionId: payload.positionId };
    const fail = async (code: ErrorCode): Promise<JobResult> => {
      await this.store.finish(run, code);
      return { status: 'failed', code };
    };
    const search = await this.searches.find(payload.searchId);
    if (search === null) {
      await this.store.finish(run, null);
      return { skipped: 'missing' };
    }
    if (search.organizationId !== payload.organizationId) {
      await this.store.finish(run, null);
      throw new UnrecoverableError(
        `Expert search ${payload.searchId} is not organization ${payload.organizationId}'s.`,
      );
    }
    if (this.reader === null || (await this.spend.reached(['L3'], this.clock.now())) !== null) {
      return fail('service_unavailable');
    }
    const checked = await this.store.checked(payload.searchId, payload.positionId);
    const wanted = payload.expertIds.filter(
      (expertId) => checked.get(expertId) !== payload.requirementsKey,
    );
    const profiles = await this.store.profiles(wanted);
    const candidates = wanted.flatMap((expertId) => {
      const profile = profiles.get(expertId);
      return profile === undefined ? [] : [{ expertId, text: renderProfile(profile) }];
    });
    if (candidates.length === 0) {
      await this.store.finish(run, null);
      return { skipped: 'nothing to check' };
    }
    const asked = JSON.stringify(payload.requirements).length + payload.title.length;
    const calls = candidates.map((candidate) => evidenceCall(asked + candidate.text.length));
    const reservation = await this.quota.reserve(
      payload.organizationId,
      calls.reduce((sum, call) => sum + call.inputTokens + call.maxOutputTokens, 0),
      this.clock.now(),
    );
    if (reservation === null) {
      return fail('quota_exhausted');
    }
    const reader = this.reader;
    const hold = this.spend.open('extraction');
    let cap: CapReached | null = null;
    let read = 0;
    let failures = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    try {
      for (let start = 0; start < candidates.length; start += AT_ONCE) {
        const round = candidates.slice(start, start + AT_ONCE);
        cap = await hold.cover(calls.slice(start, start + AT_ONCE));
        if (cap !== null) {
          break;
        }
        const results = await Promise.all(
          round.map((candidate) =>
            reader.read(
              {
                position: payload.title,
                requirements: payload.requirements,
                profile: candidate.text,
                language: payload.locale,
              },
              { signal: context.signal },
            ),
          ),
        );
        for (const [index, result] of results.entries()) {
          const candidate = round[index];
          if (result.meta !== null) {
            inputTokens += totalInputTokens(result.meta.usage);
            outputTokens += result.meta.usage.outputTokens;
          }
          if (!result.ok || candidate === undefined) {
            failures += 1;
            if (!result.ok) {
              this.spend.noteFailure(`${result.reason}: ${result.message}`, this.clock.now());
            }
            continue;
          }
          const evidence: StoredExpertEvidence = {
            requirementsKey: payload.requirementsKey,
            // The reader answers by the ids it was given: the requirements' own.
            items: result.value.flatMap((finding) => {
              const requirement = payload.requirements.find((entry) => entry.id === finding.id);
              return requirement === undefined
                ? []
                : [
                    {
                      requirement: requirement.id,
                      outcome: finding.outcome,
                      quote: finding.quote,
                      reason: finding.reason,
                    },
                  ];
            }),
            model: result.meta.model,
            promptVersion: EVIDENCE_PROMPT_VERSION,
            checkedAt: this.clock.now().toISOString(),
          };
          await this.store.save(payload.searchId, payload.positionId, candidate.expertId, evidence);
          read += 1;
        }
      }
    } finally {
      // Also when a call throws (a cancelled job): what was read is paid for and shown.
      if (inputTokens + outputTokens > 0) {
        await this.quota.settle(reservation, inputTokens, outputTokens);
      } else {
        await this.quota.release(reservation);
      }
      await this.spend.release(hold);
      await this.store.finish(run, read === 0 ? 'service_unavailable' : null);
    }
    return {
      checked: read,
      failures,
      inputTokens,
      outputTokens,
      ...(cap === null ? {} : { spendCap: cap }),
    };
  }
}
