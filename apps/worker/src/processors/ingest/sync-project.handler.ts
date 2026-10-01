import type { JobPayload } from '@pintell/jobs';
import { syncProject } from '@pintell/sources/worldbank';
import { Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { namedTeamLeads, projectDocumentRows, projectRow } from './project-rows.js';
import { ProjectStore } from './project-store.js';
import { Upstreams } from './upstreams.js';

const DAY_MS = 86_400_000;
/**
 * A staff page changes when a person changes post; a month keeps titles
 * current at one GET per person per month on the Bank's own domain.
 */
export const STAFF_PAGE_REFRESH_DAYS = 30;
/** Bounds the staff lookups one project sync may make (upstream lists one to three leads). */
const MAX_STAFF_LOOKUPS = 5;

/**
 * Mirrors one World Bank project (L-05): metadata, WDS documents, the ESRS
 * pick, and the task team leads with their Bank staff pages (L-06).
 *
 * Never fails for an upstream error: the attempt is recorded on the project
 * row with a widening backoff (a project upstream has never heard of costs two
 * requests a week, not two every cycle), and the sync-projects sweep retries
 * it when due. The job itself is attempted once.
 */
@Injectable()
export class SyncProjectHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly store: ProjectStore,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'sync-project'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const config = this.upstreams.projectsConfig;
    const result = await syncProject(this.upstreams.projects, payload.projectId, {
      retryBaseMinutes: config.retryBaseMinutes,
      retryMaxDays: config.retryMaxDays,
      previousErrorCount: (await this.store.errorCount(payload.projectId)) ?? 0,
      now,
      signal: context.signal,
    });
    if (result === null) {
      return { skipped: 'blank_project_id' };
    }
    const leads = result.project === null ? null : namedTeamLeads(result.project.teamLead);
    await this.store.save(
      result.projectId,
      projectRow(result, now),
      projectDocumentRows(result, now),
      leads,
    );
    if (result.failure !== null) {
      context.log.warn(
        {
          projectId: result.projectId,
          failure: result.failure,
          retryAt: result.attempt.nextRetryAt,
        },
        'project sync failed; backoff armed',
      );
    }
    const staffChecked = await this.#checkStaffPages(leads ?? [], now, context);
    return {
      projectId: result.projectId,
      ok: result.failure === null,
      failure: result.failure,
      documents: result.documents?.length ?? null,
      documentsTruncated: result.documentsTruncated,
      esrs: result.esrs !== null,
      teamLeads: leads?.length ?? 0,
      staffChecked,
      errorCount: result.attempt.errorCount,
    };
  }

  /**
   * Looks up each due team lead's author page. `not_found` is an answer and is
   * recorded; `failed` is an outage and leaves the person due for next time
   * (legacy folded both into "not found" and marked people pageless for a bad
   * minute upstream).
   */
  async #checkStaffPages(
    leads: readonly { readonly key: string; readonly name: string }[],
    now: Date,
    context: JobContext,
  ): Promise<number> {
    const staleBefore = new Date(now.getTime() - STAFF_PAGE_REFRESH_DAYS * DAY_MS);
    const due = new Set(
      await this.store.staffCheckDue(
        leads.map((lead) => lead.key),
        staleBefore,
      ),
    );
    let checked = 0;
    for (const lead of leads
      .filter((candidate) => due.has(candidate.key))
      .slice(0, MAX_STAFF_LOOKUPS)) {
      const lookup = await this.upstreams.staff.lookup(lead.name, context.signal);
      if (lookup.status === 'failed') {
        context.log.warn(
          { teamLead: lead.key, error: lookup.error.message },
          'staff page lookup failed',
        );
        continue;
      }
      await this.store.saveStaffLookup(lead.key, lookup, now);
      checked += 1;
    }
    return checked;
  }
}
