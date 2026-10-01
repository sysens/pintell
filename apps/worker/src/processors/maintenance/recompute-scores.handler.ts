import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { scoreNotice, type StoredRequirement } from './score-notice.js';
import { type ScoredNotice, ScoreStore } from './score-store.js';

const ORGANIZATION_PAGE = 100;
/** Notices scored per transaction: bounded so one organization never holds a long write. */
const NOTICE_PAGE = 200;

function byNotice(rows: readonly StoredRequirement[]): Map<string, StoredRequirement[]> {
  const grouped = new Map<string, StoredRequirement[]>();
  for (const row of rows) {
    grouped.set(row.noticeId, [...(grouped.get(row.noticeId) ?? []), row]);
  }
  return grouped;
}

/**
 * Recomputes the cached readiness (`compliance_scores`) and fit
 * (`match_scores`) of one organization, or of every confirmed one, against
 * the open focus opportunities and every tender it already has a score for.
 *
 * Both tables are caches, never a verdict source (the assessment endpoint
 * recomputes live); this keeps lists and recommendations current after a
 * profile, declaration, requirement or FX change. Idempotent: the same inputs
 * write the same rows. Semantic similarity is left out (null, "unknown", never
 * zero) until the vector index supplies it.
 */
@Injectable()
export class RecomputeScoresHandler {
  constructor(
    private readonly store: ScoreStore,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
  ) {}

  async handle(payload: JobPayload<'recompute-scores'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const fx = await this.store.fxRates(now);
    const rules = { rfpInTor: this.settings.features.rfpInTorCompliance };
    const members = focusScope(this.settings.features).members;
    const totals = {
      organizations: 0,
      notices: 0,
      assessed: 0,
      invalidProfiles: 0,
      invalidRequirements: 0,
    };
    let afterOrganization: string | null = null;
    for (;;) {
      const organizations = await this.store.organizations(
        payload.organizationId,
        afterOrganization,
        ORGANIZATION_PAGE,
      );
      for (const organization of organizations) {
        context.signal.throwIfAborted();
        const facts = await this.store.organizationFacts(organization.id, organization.kind);
        totals.organizations += 1;
        totals.invalidProfiles += facts.invalidProfile ? 1 : 0;
        let afterNotice: string | null = null;
        for (;;) {
          const notices = await this.store.notices(
            organization.id,
            now,
            members,
            afterNotice,
            NOTICE_PAGE,
          );
          if (notices.length === 0) {
            break;
          }
          const requirements = byNotice(
            await this.store.requirements(
              notices.map((notice) => notice.id),
              organization.id,
            ),
          );
          const scored: ScoredNotice[] = notices.map((notice) => {
            const result = scoreNotice(
              facts,
              notice,
              requirements.get(notice.id) ?? [],
              fx,
              now,
              rules,
            );
            totals.invalidRequirements += result.invalidRequirements;
            totals.assessed += result.compliance === null ? 0 : 1;
            return { noticeId: notice.id, compliance: result.compliance, match: result.match };
          });
          await this.store.save(organization.id, scored);
          totals.notices += notices.length;
          afterNotice = notices.at(-1)?.id ?? null;
          if (notices.length < NOTICE_PAGE) {
            break;
          }
        }
      }
      if (organizations.length < ORGANIZATION_PAGE) {
        break;
      }
      afterOrganization = organizations.at(-1)?.id ?? null;
    }
    if (totals.invalidProfiles + totals.invalidRequirements > 0) {
      context.log.warn(
        totals,
        'some stored profiles or requirements no longer validate and were left out',
      );
    }
    return { organizationId: payload.organizationId ?? null, ...totals };
  }
}
