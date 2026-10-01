import { Inject, Injectable } from '@nestjs/common';
import {
  type TeamLeadDetail,
  teamLeadDetailSchema,
  type TeamLeadListQuery,
  type TeamLeadListResponse,
  teamLeadListResponseSchema,
} from '@pintell/contracts';
import { notices } from '@pintell/db/schema';
import { teamLeadKeyFromSlug } from '@pintell/domain/tenders';
import { inArray } from 'drizzle-orm';

import { notFound } from '../../common/errors/app-error.js';
import { buildPage, toLimitOffset } from '../../common/http/pagination.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { toTenderListItem } from '../catalog/notice-list.js';
import { toTeamLeadDetail, toTeamLeadRow } from './team-lead.mapper.js';
import { openFirstOrder, TeamLeadsRepository } from './team-leads.repository.js';

/** Notices listed on the page (open first); the stats count all of them. */
const TEAM_LEAD_NOTICES_LIMIT = 50;
const DETAIL_TTL_SECONDS = 300;
const ROSTER_TTL_SECONDS = 300;

/**
 * `GET /v1/team-leads` and `GET /v1/team-leads/:slug` (L-59). Serves what is stored and never starts a
 * lookup: a lead nobody has enriched yet still resolves, to a page that says
 * so (`checkedAt: null`). The useful half — which projects the lead runs and
 * which of their tenders are open — is exact, read from the mirror itself.
 */
@Injectable()
export class TeamLeadsService {
  constructor(
    private readonly leads: TeamLeadsRepository,
    private readonly catalog: NoticeCatalogRepository,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  /** `GET /v1/team-leads`: the roster, searchable by name. */
  list(query: TeamLeadListQuery): Promise<TeamLeadListResponse> {
    return this.cache.getOrLoad(
      {
        namespace: 'team-leads:list',
        key: { q: query.q ?? null, page: query.page, pageSize: query.pageSize },
        ttlSeconds: ROSTER_TTL_SECONDS,
        tags: [CACHE_TAGS.tenders],
        schema: teamLeadListResponseSchema,
      },
      async () => {
        const [records, total] = await Promise.all([
          this.leads.roster(query.q, toLimitOffset(query), new Date()),
          this.leads.rosterCount(query.q),
        ]);
        const items = records.flatMap((record) => toTeamLeadRow(record) ?? []);
        return buildPage(items, query, { total, isEstimate: false });
      },
    );
  }

  detail(slug: string): Promise<TeamLeadDetail> {
    return this.cache.getOrLoad(
      {
        namespace: 'team-leads:detail',
        key: slug,
        ttlSeconds: DETAIL_TTL_SECONDS,
        tags: [CACHE_TAGS.tenders],
        schema: teamLeadDetailSchema,
      },
      () => this.load(slug),
    );
  }

  private async load(slug: string): Promise<TeamLeadDetail> {
    const key = teamLeadKeyFromSlug(slug);
    const lead = await this.leads.find(key);
    if (lead === null) {
      throw notFound();
    }
    const now = new Date();
    const projects = await this.leads.projectsLedBy(key);
    const ids = projects.map((project) => project.id);
    if (ids.length === 0) {
      return toTeamLeadDetail(slug, lead, projects, [], { notices: 0, open: 0 });
    }
    const [rows, counts] = await Promise.all([
      this.catalog.listRows(inArray(notices.projectId, ids), openFirstOrder(now), {
        limit: TEAM_LEAD_NOTICES_LIMIT,
        offset: 0,
      }),
      this.leads.noticeCounts(ids, now),
    ]);
    return toTeamLeadDetail(
      slug,
      lead,
      projects,
      rows.map((row) => toTenderListItem(row, now)),
      counts,
    );
  }
}
