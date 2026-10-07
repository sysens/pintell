import { Injectable } from '@nestjs/common';
import {
  ensureError,
  type RecommendationItem,
  type RecommendationsQuery,
  type RecommendationsResponse,
  recommendationsResponseSchema,
} from '@pintell/contracts';
import { assess, m3Rules, singleBid } from '@pintell/domain/compliance';
import { InjectPinoLogger } from 'nestjs-pino';

import { buildPage, toLimitOffset } from '../../common/http/pagination.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { evaluables } from '../compliance/assessment-engine.js';
import {
  ComplianceContextService,
  declarationMap,
} from '../compliance/compliance-context.service.js';
import { FxRatesService } from '../compliance/fx-rates.service.js';
import { scoreFor } from '../compliance/match-view.js';
import { VendorRepository } from '../compliance/vendor.repository.js';
import { visibleRequirements } from '../compliance/visible-requirements.js';
import { toTenderListItem } from '../catalog/notice-list.js';
import {
  type CandidateRow,
  type NoticeRequirement,
  RecommendationsRepository,
} from './recommendations.repository.js';

/** With at least this many cached scores the list is read straight from `match_scores`. */
export const ENOUGH_STORED_SCORES = 20;
/** Tenders scored in the request when the cache is thin: bounded work, whatever the corpus size. */
export const ON_THE_FLY_CANDIDATES = 40;
const CACHE_TTL_SECONDS = 600;

interface Ranked {
  readonly item: RecommendationItem;
  readonly deadline: number;
}

function byRank(left: Ranked, right: Ranked): number {
  return (
    right.item.matchScore - left.item.matchScore ||
    left.deadline - right.deadline ||
    (left.item.id < right.item.id ? -1 : 1)
  );
}

/**
 * `GET /v1/recommendations` (L-63): open tenders ranked by match with the
 * active organization. Reads the `match_scores` cache the worker maintains;
 * while that cache is thin (a new organization, a changed profile) it scores a
 * bounded set of the most promising open tenders in the request and queues
 * `recompute-scores`, so the next visit reads the full ranking. Cached per
 * organization for ten minutes and invalidated with every tender sync.
 */
@Injectable()
export class RecommendationsService {
  constructor(
    private readonly repository: RecommendationsRepository,
    private readonly contexts: ComplianceContextService,
    private readonly vendors: VendorRepository,
    private readonly fx: FxRatesService,
    private readonly cache: CacheService,
    private readonly jobs: JobsService,
    @InjectPinoLogger(RecommendationsService.name) private readonly logger: LogSink,
  ) {}

  list(organizationId: string, query: RecommendationsQuery): Promise<RecommendationsResponse> {
    return this.cache.getOrLoad(
      {
        namespace: 'recommendations',
        key: {
          organizationId,
          page: query.page,
          pageSize: query.pageSize,
          minScore: query.minScore ?? 0,
          audience: query.audience ?? 'any',
        },
        ttlSeconds: CACHE_TTL_SECONDS,
        tags: [CACHE_TAGS.tenders],
        schema: recommendationsResponseSchema,
      },
      () => this.compute(organizationId, query, new Date()),
    );
  }

  async compute(
    organizationId: string,
    query: RecommendationsQuery,
    now: Date,
  ): Promise<RecommendationsResponse> {
    const minScore = query.minScore ?? 0;
    const { audience } = query;
    const { limit, offset } = toLimitOffset(query);
    const stored = await this.repository.scored(organizationId, now, {
      minScore,
      limit,
      offset,
      audience,
    });
    if (stored.total >= ENOUGH_STORED_SCORES) {
      const items = stored.rows.map((row) => ({
        ...toTenderListItem(row, now),
        matchScore: row.matchScore,
        hardEligibilityPass: row.hardEligibilityPass,
      }));
      return buildPage(items, query, { total: stored.total, isEstimate: false });
    }

    await this.queueRecompute(organizationId);
    const [cached, computed] = await Promise.all([
      this.repository.scored(organizationId, now, {
        minScore,
        limit: ENOUGH_STORED_SCORES,
        offset: 0,
        audience,
      }),
      this.scoreCandidates(organizationId, now, audience),
    ]);
    const ranked: Ranked[] = [
      ...cached.rows.map((row) => ({
        item: {
          ...toTenderListItem(row, now),
          matchScore: row.matchScore,
          hardEligibilityPass: row.hardEligibilityPass,
        },
        deadline: row.deadlineAt?.getTime() ?? Number.MAX_SAFE_INTEGER,
      })),
      ...computed,
    ]
      .filter((entry) => entry.item.matchScore >= minScore)
      .sort(byRank);
    // An estimate: only a bounded set of candidates was scored in this request.
    return buildPage(
      ranked.slice(offset, offset + limit).map((entry) => entry.item),
      query,
      {
        total: ranked.length,
        isEstimate: true,
      },
    );
  }

  private async scoreCandidates(
    organizationId: string,
    now: Date,
    audience: RecommendationsQuery['audience'],
  ): Promise<Ranked[]> {
    const vendor = await this.contexts.vendor(organizationId);
    const candidates = await this.repository.candidates(
      organizationId,
      now,
      vendor,
      ON_THE_FLY_CANDIDATES,
      audience,
    );
    if (candidates.length === 0) {
      return [];
    }
    const [requirements, fx] = await Promise.all([
      this.repository.requirements(
        candidates.map((candidate) => candidate.id),
        organizationId,
      ),
      this.fx.current(),
    ]);
    const byNotice = new Map<string, NoticeRequirement[]>();
    for (const row of requirements) {
      byNotice.set(row.noticeId, [...(byNotice.get(row.noticeId) ?? []), row]);
    }
    const visible = new Map(
      candidates.map((candidate) => [
        candidate.id,
        visibleRequirements(byNotice.get(candidate.id) ?? [], this.contexts.rules()).rows,
      ]),
    );
    const shown = [...visible.values()].flat();
    const declarations = declarationMap(
      await this.vendors.declarations(
        organizationId,
        shown.map((row) => row.criterionId),
      ),
      shown,
    );
    const bid = singleBid(vendor.capability, vendor.name);
    return candidates.map((candidate: CandidateRow): Ranked => {
      const rows = visible.get(candidate.id) ?? [];
      const bidder = { audience: candidate.audience, bidderKind: vendor.kind };
      const assessment =
        rows.length === 0
          ? null
          : assess(evaluables(rows, 'en'), bid, {
              declarations,
              fx,
              bidder,
              // The same rules the tender page and the worker's ranking apply.
              rules: m3Rules(candidate.noticeDate, now, candidate.source),
            });
      const result = scoreFor(candidate, vendor, assessment, fx, now);
      return {
        item: {
          ...toTenderListItem(candidate, now),
          matchScore: result.score,
          hardEligibilityPass: result.hardEligibilityPass,
        },
        deadline: candidate.deadlineAt?.getTime() ?? Number.MAX_SAFE_INTEGER,
      };
    });
  }

  /** The full ranking is the worker's job; a queue outage costs freshness, not this response. */
  private async queueRecompute(organizationId: string): Promise<void> {
    try {
      await this.jobs.enqueue('maintenance', 'recompute-scores', { organizationId });
    } catch (error) {
      this.logger.warn(
        { err: ensureError(error), organizationId },
        'score recomputation not queued for recommendations',
      );
    }
  }
}
