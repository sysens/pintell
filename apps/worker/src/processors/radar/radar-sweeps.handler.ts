import { RADAR_PANEL_STALE_DAYS } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { RADAR_RULES_VERSION, runNoticeRadars, topSeverity } from '@pintell/domain/radar';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { RadarProjectHandler } from './radar-project.handler.js';
import { readNotices } from './radar-reads.js';
import { RadarSources } from './radar-sources.js';
import {
  panelFetchedAt,
  recordSweep,
  replacePanelCases,
  saveNoticeRadars,
  unprojectedNoticesDue,
  worldBankProjectIds,
} from './radar-writes.js';

/** Fewer cases than this is a broken page, not a register the Panel emptied. */
const MIN_PANEL_CASES = 100;

const PANEL_STALE_MS = RADAR_PANEL_STALE_DAYS * 86_400_000;

/**
 * The daily pass: one `radar-project` per World Bank project with a notice,
 * deduplicated, so dates ("days left", the three-year window) and peer
 * baselines move every day; and `radar-notices` for notices without a
 * project whose radar is missing or computed under older rules. An empty or overdue Inspection Panel register is
 * refreshed ahead of the projects (one queue, one job at a time), so a first
 * deployment does not wait for Monday's refresh to check any project.
 */
@Injectable()
export class RadarSweepHandler {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
  ) {}

  async handle(_payload: JobPayload<'radar-sweep'>, context: JobContext): Promise<JobResult> {
    const startedAt = this.clock.now();
    const panelAt = await panelFetchedAt(this.db);
    const panelDue = panelAt === null || startedAt.getTime() - panelAt.getTime() > PANEL_STALE_MS;
    if (panelDue) {
      await this.jobs.enqueue(
        'enrich',
        'refresh-panel-cases',
        {},
        { requestId: context.requestId },
      );
    }
    const projects = await worldBankProjectIds(this.db);
    await this.jobs.enqueueMany(
      'enrich',
      'radar-project',
      projects.map((projectId) => ({ projectId, refresh: false })),
      { requestId: context.requestId },
    );
    const unprojected = await unprojectedNoticesDue(this.db, RADAR_RULES_VERSION);
    await this.jobs.enqueueMany(
      'enrich',
      'radar-notices',
      noticeBatches(unprojected).map((noticeIds) => ({ noticeIds })),
      { requestId: context.requestId },
    );
    // After the queueing, so a logged sweep always means its projects are on the queue.
    await recordSweep(this.db, { startedAt, queued: projects.length, panelRefreshed: panelDue });
    return { queued: projects.length, notices: unprojected.length, panelRefreshed: panelDue };
  }
}

/** The most notices one `radar-notices` job takes (its payload's limit). */
export const RADAR_NOTICES_BATCH = 500;

/** Notice ids cut into `radar-notices` payloads, in order. */
export function noticeBatches(ids: readonly string[], size = RADAR_NOTICES_BATCH): string[][] {
  const batches: string[][] = [];
  for (let start = 0; start < ids.length; start += size) {
    batches.push(ids.slice(start, start + size));
  }
  return batches;
}

/** Notices that name no project: only their own and their award's radars apply. */
@Injectable()
export class RadarNoticesHandler {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly project: RadarProjectHandler,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'radar-notices'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const notices = (await readNotices(this.db, payload.noticeIds)).filter(
      (notice) => notice.projectId === null,
    );
    if (notices.length === 0) {
      return { computed: 0 };
    }
    const input = await this.project.input('', notices, now);
    const rows = notices.map((notice) => {
      const ownAward = input.projectAwards.find((award) => award.notice.id === notice.id) ?? null;
      const results = runNoticeRadars({
        ...input,
        notice,
        project: null,
        projectNotices: [notice],
        ownAward,
      });
      return { noticeId: notice.id, projectId: null, results, topSeverity: topSeverity(results) };
    });
    await saveNoticeRadars(this.db, rows, RADAR_RULES_VERSION, now);
    const alerted = await this.project.alert(rows, now, context);
    return { computed: rows.length, alerted };
  }
}

/** The Inspection Panel's register, replaced whole each week. */
@Injectable()
export class RefreshPanelCasesHandler {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly sources: RadarSources,
    private readonly clock: Clock,
  ) {}

  async handle(
    _payload: JobPayload<'refresh-panel-cases'>,
    context: JobContext,
  ): Promise<JobResult> {
    const cases = await this.sources.panelCases(context.signal);
    if (cases.length < MIN_PANEL_CASES) {
      // The stored register is kept: a short page is more likely a changed site than closed cases.
      throw new Error(
        `the Inspection Panel page listed ${String(cases.length)} cases, fewer than ${String(MIN_PANEL_CASES)}`,
      );
    }
    await replacePanelCases(this.db, cases, this.clock.now());
    return {
      cases: cases.length,
      withProject: cases.filter((item) => item.projectIds.length > 0).length,
    };
  }
}
