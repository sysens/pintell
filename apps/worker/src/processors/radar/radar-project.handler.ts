import type { RadarResult } from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { DocumentFetcher } from '@pintell/documents/fetch';
import {
  awardCurrencies,
  prepareRadarSanctions,
  RADAR_RULES_VERSION,
  runNoticeRadars,
  runProjectRadars,
  topSeverity,
  type PreparedSanction,
  type RadarInput,
  type RadarNotice,
  type RadarProject,
} from '@pintell/domain/radar';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import { Clock } from '../../infra/clock.js';
import { DATABASE } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import {
  type PeerShares,
  readEstimates,
  readFxRates,
  readPanelCases,
  readPanelDocuments,
  readPeerShares,
  readStoredIsrs,
  usdRateFrom,
} from './radar-context.js';
import { alertHighSignals } from './radar-alerts.js';
import { refreshIsrs } from './radar-isr.js';
import { readSanctions } from './radar-sanctions.js';
import { readAwards, readProject, readProjectNotices } from './radar-reads.js';
import { RadarSources } from './radar-sources.js';
import {
  panelFetchedAt,
  saveEstimates,
  saveNoticeRadars,
  saveProjectRadars,
} from './radar-writes.js';

/** Estimates move only when a notice is published: re-read weekly. */
const ESTIMATES_EVERY_MS = 7 * 86_400_000;
/** Peer baselines change slowly; one query per worker process every six hours. */
const PEERS_EVERY_MS = 6 * 3_600_000;

/** A project the notices name but the mirror has not brought yet: what its notices say. */
function projectFromNotices(projectId: string, notices: readonly RadarNotice[]): RadarProject {
  return {
    id: projectId,
    name: null,
    country: notices[0]?.country ?? null,
    implementingAgency: null,
    teamLead: null,
    approvalDate: null,
    closingDate: null,
  };
}

/**
 * The radar of one World Bank project (docs/RADAR.md): refreshes the ISRs and
 * cost estimates that are due, then computes every notice's radars and the
 * project's own from what the database holds, and stores them.
 */
@Injectable()
export class RadarProjectHandler {
  #peers: { at: number; shares: PeerShares } | null = null;
  #sanctions: { fetchedAt: string | null; entries: PreparedSanction[] } | null = null;
  readonly #estimatesRead = new Map<string, number>();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fetcher: DocumentFetcher,
    private readonly sources: RadarSources,
    private readonly clock: Clock,
  ) {}

  async handle(payload: JobPayload<'radar-project'>, context: JobContext): Promise<JobResult> {
    const now = this.clock.now();
    const { projectId } = payload;
    const notices = await readProjectNotices(this.db, projectId);
    if (notices.length === 0) {
      return { projectId, skipped: 'no World Bank notices' };
    }
    const isr = await refreshIsrs(this.db, this.fetcher, projectId, {
      force: payload.refresh,
      now,
      signal: context.signal,
    });
    const estimatesRead = await this.refreshEstimates(
      projectId,
      notices,
      payload.refresh,
      now,
      context,
    );
    const input = await this.input(projectId, notices, now);
    const projectResults = runProjectRadars(input);
    const awardById = new Map(input.projectAwards.map((award) => [award.notice.id, award]));
    const rows = notices.map((notice) => {
      const results = runNoticeRadars({
        ...input,
        notice,
        ownAward: awardById.get(notice.id) ?? null,
      });
      return { noticeId: notice.id, projectId, results, topSeverity: topSeverity(results) };
    });
    await saveNoticeRadars(this.db, rows, RADAR_RULES_VERSION, now);
    const alerted = await this.alert(rows, now, context);
    const latestIsr = input.isrReports?.[0] ?? null;
    await saveProjectRadars(
      this.db,
      {
        projectId,
        results: projectResults,
        sources: {
          noticesCompared: notices.length,
          awardsCompared: input.projectAwards.length,
          sanctionsFetchedAt: input.sanctions.fetchedAt,
          isrDate: latestIsr?.archivedOn ?? null,
          isrSequence: latestIsr?.sequence ?? null,
          panelFetchedAt: (await panelFetchedAt(this.db))?.toISOString() ?? null,
        },
      },
      RADAR_RULES_VERSION,
      now,
    );
    const signals = (results: readonly RadarResult[]) =>
      results.filter((result) => result.outcome === 'signal').length;
    return {
      projectId,
      notices: rows.length,
      noticeSignals: rows.reduce((sum, row) => sum + signals(row.results), 0),
      projectSignals: signals(projectResults),
      isrFetched: isr.fetched,
      isrFailed: isr.failed,
      estimatesRead,
      alerted,
    };
  }

  /**
   * The high-signal alerts of this run. A failure is logged, not thrown: the
   * stored results stand, and the next run alerts whoever this one missed.
   */
  async alert(
    rows: readonly { readonly noticeId: string; readonly results: readonly RadarResult[] }[],
    now: Date,
    context: JobContext,
  ): Promise<number> {
    try {
      return await alertHighSignals(this.db, rows, now);
    } catch (caught) {
      context.log.warn({ err: caught }, 'radar alerts could not be written');
      return 0;
    }
  }

  async input(projectId: string, notices: readonly RadarNotice[], now: Date): Promise<RadarInput> {
    const [awards, estimates] = await Promise.all([
      readAwards(this.db, notices),
      readEstimates(
        this.db,
        notices.map((notice) => notice.id),
      ),
    ]);
    // Every currency a price is printed in, a contract's parts and the estimates included.
    const currencies = [
      ...new Set([
        ...awards.flatMap((award) => awardCurrencies(award)),
        ...[...estimates.values()].map((estimate) => estimate.currency.toUpperCase()),
      ]),
    ];
    const [project, stored, panel, panelDocuments, fx, sanctions, peers] = await Promise.all([
      readProject(this.db, projectId),
      readStoredIsrs(this.db, projectId),
      readPanelCases(this.db),
      readPanelDocuments(this.db, projectId),
      readFxRates(this.db, currencies),
      this.sanctionsList(),
      this.peerShares(now),
    ]);
    const reports = stored.flatMap((row) =>
      row.status === 'parsed' && row.report !== null ? [row.report] : [],
    );
    const first = notices[0];
    if (first === undefined) {
      throw new Error(`radar ${projectId}: no notices to run on`);
    }
    return {
      today: now.toISOString().slice(0, 10),
      notice: first,
      project: project ?? projectFromNotices(projectId, notices),
      projectNotices: notices,
      projectAwards: awards,
      ownAward: null,
      sanctions,
      isrReports: reports.length === 0 ? null : reports,
      panelCases: panel.cases,
      panelDocuments,
      estimates,
      usdRate: usdRateFrom(fx),
      peers: {
        singleBidShareByCountry: peers.singleBid,
        massRejectionShareByCountry: peers.massRejection,
      },
    };
  }

  private async refreshEstimates(
    projectId: string,
    notices: readonly RadarNotice[],
    force: boolean,
    now: Date,
    context: JobContext,
  ): Promise<number> {
    const last = this.#estimatesRead.get(projectId);
    if (!force && last !== undefined && now.getTime() - last < ESTIMATES_EVERY_MS) {
      return 0;
    }
    try {
      const held = new Set(notices.map((notice) => notice.id));
      const rows = (await this.sources.estimates(projectId, context.signal)).filter((row) =>
        held.has(row.noticeId),
      );
      await saveEstimates(this.db, rows, now);
      this.#estimatesRead.set(projectId, now.getTime());
      return rows.length;
    } catch (caught) {
      // The radar still runs: `price_above_estimate` reads "no estimate" for this project.
      context.log.warn({ err: caught, projectId }, 'World Bank estimates could not be read');
      return 0;
    }
  }

  private async sanctionsList(): Promise<RadarInput['sanctions']> {
    const { entries, fetchedAt } = await readSanctions(this.db);
    if (this.#sanctions === null || this.#sanctions.fetchedAt !== fetchedAt) {
      this.#sanctions = { fetchedAt, entries: prepareRadarSanctions(entries) };
    }
    return this.#sanctions;
  }

  private async peerShares(now: Date): Promise<PeerShares> {
    if (this.#peers === null || now.getTime() - this.#peers.at > PEERS_EVERY_MS) {
      this.#peers = { at: now.getTime(), shares: await readPeerShares(this.db) };
    }
    return this.#peers.shares;
  }
}
