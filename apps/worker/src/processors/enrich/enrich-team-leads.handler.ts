import { lookUpTeamLead, type SearchProvider, type TeamLeadProfile } from '@pintell/ai/enrichment';
import type { Database } from '@pintell/db';
import { projects, projectTeamLeads, type TeamLeadLink, teamLeads } from '@pintell/db/schema';
import type { DocumentFetcher } from '@pintell/documents/fetch';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';
import { eq, isNull, sql } from 'drizzle-orm';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import {
  DATABASE,
  LIVENESS_FETCHER,
  SEARCH_PROVIDER,
  WORKER_SETTINGS,
} from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { livenessProbe } from './liveness.js';
import { type StoredTeamLead, teamLeadUpdate, type TeamLeadUpdate } from './team-lead-update.js';

export interface TeamLeadContext {
  readonly project: string | null;
  readonly country: string | null;
}

export abstract class TeamLeadStore {
  abstract unenriched(limit: number): Promise<StoredTeamLead[]>;
  /** A project the person leads, to tell namesakes apart. */
  abstract context(key: string): Promise<TeamLeadContext>;
  abstract save(key: string, update: TeamLeadUpdate): Promise<void>;
}

@Injectable()
export class DrizzleTeamLeadStore extends TeamLeadStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  unenriched(limit: number): Promise<StoredTeamLead[]> {
    return this.db
      .select({
        key: teamLeads.slug,
        name: teamLeads.name,
        title: teamLeads.title,
        unit: teamLeads.unit,
        dutyStation: teamLeads.dutyStation,
        email: teamLeads.email,
        emailSource: teamLeads.emailSource,
      })
      .from(teamLeads)
      .where(isNull(teamLeads.enrichedAt))
      .orderBy(teamLeads.createdAt, teamLeads.slug)
      .limit(limit);
  }

  async context(key: string): Promise<TeamLeadContext> {
    const [row] = await this.db
      .select({ project: projects.name, country: projects.country })
      .from(projectTeamLeads)
      .innerJoin(projects, eq(projects.id, projectTeamLeads.projectId))
      .where(eq(projectTeamLeads.teamLeadSlug, key))
      .orderBy(sql`${projects.boardApprovalDate} desc nulls last`)
      .limit(1);
    return { project: row?.project ?? null, country: row?.country ?? null };
  }

  async save(key: string, update: TeamLeadUpdate): Promise<void> {
    await this.db
      .update(teamLeads)
      .set({
        title: update.title,
        unit: update.unit,
        dutyStation: update.dutyStation,
        ...(update.email === undefined
          ? {}
          : {
              email: update.email.address,
              emailSource: update.email.source,
              emailConfidence: update.email.confidence,
            }),
        ...(update.summary === undefined ? {} : { summary: update.summary }),
        ...(update.links === undefined ? {} : { links: update.links }),
        ...(update.enrichedAt === null ? {} : { enrichedAt: update.enrichedAt }),
      })
      .where(eq(teamLeads.slug, key));
  }
}

/** The profile's links that answer, as stored links. Dead links are not kept. */
async function liveLinks(
  profile: TeamLeadProfile,
  isLive: (url: string) => Promise<boolean>,
): Promise<TeamLeadLink[]> {
  const kept: TeamLeadLink[] = [];
  for (const link of profile.links) {
    if (await isLive(link.url)) {
      kept.push({ kind: link.kind, url: link.url });
    }
  }
  return kept;
}

/**
 * World Bank task team leaders' published professional profiles (L-15), the
 * weakest contact tier: metered web search, only with ENRICHMENT_AI_ENABLED.
 * The pattern address is written whatever the search does; links are kept
 * only when the SSRF-safe probe finds something answering there.
 */
@Injectable()
export class EnrichTeamLeadsHandler {
  constructor(
    private readonly store: TeamLeadStore,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(SEARCH_PROVIDER) private readonly provider: SearchProvider | null,
    @Inject(LIVENESS_FETCHER) private readonly fetcher: Pick<DocumentFetcher, 'fetch'>,
  ) {}

  async handle(payload: JobPayload<'enrich-team-leads'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.enrichmentAi) {
      return { skipped: 'disabled' };
    }
    // Without a provider nobody is marked enriched: the people stay due for
    // when one is configured (their pattern address is set at project sync).
    if (this.provider === null) {
      return { skipped: 'no_provider' };
    }
    const isLive = livenessProbe(this.fetcher, context.signal);
    let checked = 0;
    let deferred = 0;
    let verified = 0;
    for (const person of await this.store.unenriched(payload.limit)) {
      const about = await this.store.context(person.key);
      const lookup = await lookUpTeamLead(
        this.provider,
        { name: person.name, country: about.country, project: about.project },
        { signal: context.signal },
      );
      const links = lookup.status === 'checked' ? await liveLinks(lookup.profile, isLive) : [];
      const update = teamLeadUpdate(person, lookup, links, this.clock.now());
      await this.store.save(person.key, update);
      verified += update.email?.source === 'verified' ? 1 : 0;
      if (update.enrichedAt === null) {
        deferred += 1;
        context.log.warn(
          { teamLead: person.key },
          'team-lead search unavailable; stopping this batch',
        );
        break;
      }
      checked += 1;
    }
    return { provider: this.provider.name, checked, deferred, verifiedEmails: verified };
  }
}
