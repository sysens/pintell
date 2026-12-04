import { Inject, Injectable } from '@nestjs/common';
import {
  type AwardFeedItem,
  awardFeedItemSchema,
  type Citation,
  type AwardListQuery,
  type AwardListResponse,
  type SimilarAwardsResponse,
  similarAwardsResponseSchema,
  type TenderAward,
} from '@pintell/contracts';
import { canonicalCountry, companyNameKey, groupCountries } from '@pintell/domain/tenders';
import { SimilarAwards } from '@pintell/search';
import { z } from 'zod';

import { notFound } from '../../common/errors/app-error.js';
import { buildPage, toLimitOffset } from '../../common/http/pagination.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository } from '../catalog/notice-catalog.repository.js';
import { cacheKeyOf } from '../catalog/wire.js';
import { groupByNotice, toAwardFeedItem, toTenderAward } from './award.mapper.js';
import {
  type AwardFeedFilters,
  type AwardRecord,
  AwardsRepository,
  type PassageRecord,
} from './awards.repository.js';

/*
 * Cache lifetimes. Awards change only when the worker parses new notices,
 * which bumps the `tenders` tag, so the TTLs bound staleness between syncs
 * and the cost of a cold filter combination, not correctness.
 */
const LIST_TTL_SECONDS = 120;
const COUNT_TTL_SECONDS = 300;
const SIMILAR_TTL_SECONDS = 600;
const TAGS = [CACHE_TAGS.tenders] as const;

/** The query's domain-dependent parts resolved (canonical spelling, group, name key). */
export function resolveAwardFilters(
  query: Omit<AwardListQuery, 'page' | 'pageSize'>,
): AwardFeedFilters {
  return {
    q: query.q,
    nameKey: query.q === undefined ? undefined : companyNameKey(query.q),
    country: query.country,
    canonicalCountry: query.country === undefined ? undefined : canonicalCountry(query.country),
    countryGroupMembers:
      query.countryGroup === undefined ? undefined : groupCountries(query.countryGroup),
    category: query.category,
    subcategory: query.subcategory,
    role: query.role,
    projectId: query.projectId,
  };
}

function clampScore(score: number): number {
  return Number.isFinite(score) ? Math.min(1, Math.max(0, score)) : 0;
}

/**
 * The passage as a text citation, only while the chunk still holds exactly
 * the stored sentence: a re-index can rewrite a chunk under the same id, and
 * a highlight is located by exact match or not at all.
 */
export function passageCitation(
  passage: string,
  chunk: PassageRecord | undefined,
): Citation | null {
  if (chunk?.text.trim() !== passage || chunk.charEnd <= chunk.charStart) {
    return null;
  }
  return {
    kind: 'text',
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    start: chunk.charStart,
    end: chunk.charEnd,
  };
}

/** `GET /v1/awards`, `GET /v1/tenders/:id/similar-awards` and the tender page's award block. */
@Injectable()
export class AwardsService {
  constructor(
    private readonly awards: AwardsRepository,
    private readonly catalog: NoticeCatalogRepository,
    @Inject(SimilarAwards) private readonly neighbours: Pick<SimilarAwards, 'read'>,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  /** L-59: finished contracts with all three bidder groups, newest first. */
  async list(query: AwardListQuery): Promise<AwardListResponse> {
    const { page, pageSize, ...rest } = query;
    const filters = resolveAwardFilters(rest);
    const [items, total] = await Promise.all([
      this.cache.getOrLoad(
        {
          namespace: 'awards:list',
          key: cacheKeyOf(query),
          ttlSeconds: LIST_TTL_SECONDS,
          tags: TAGS,
          schema: z.array(awardFeedItemSchema),
        },
        async () =>
          this.feedItems(await this.awards.page(filters, toLimitOffset({ page, pageSize }))),
      ),
      this.cache.getOrLoad(
        {
          namespace: 'awards:count',
          key: cacheKeyOf(rest),
          ttlSeconds: COUNT_TTL_SECONDS,
          tags: TAGS,
          schema: z.number().int().nonnegative(),
        },
        () => this.awards.count(filters),
      ),
    ]);
    return buildPage(items, { page, pageSize }, { total, isEstimate: false });
  }

  /**
   * L-39: the precomputed neighbours (worker `compute-neighbours`), one per
   * winner, joined to their awards at read time — a re-parse can change who
   * won, so that join is never cached with the neighbours themselves. Each row
   * carries the passage the match was made on beside its score.
   */
  async similar(noticeId: string, limit: number): Promise<SimilarAwardsResponse> {
    if ((await this.catalog.findRef(noticeId)) === null) {
      throw notFound();
    }
    return this.cache.getOrLoad(
      {
        namespace: 'awards:similar',
        key: { noticeId, limit },
        ttlSeconds: SIMILAR_TTL_SECONDS,
        tags: TAGS,
        schema: similarAwardsResponseSchema,
      },
      async () => {
        const found = await this.neighbours.read(noticeId, { limit });
        const ids = found.map((neighbour) => neighbour.awardNoticeId);
        const chunkIds = found.flatMap((neighbour) => neighbour.chunkId ?? []);
        const [records, bidders, passages] = await Promise.all([
          this.awards.byNoticeIds(ids),
          this.awards.biddersOf(ids),
          this.awards.passages(chunkIds),
        ]);
        const byId = new Map(records.map((record) => [record.noticeId, record]));
        const byChunk = new Map(passages.map((chunk) => [chunk.chunkId, chunk]));
        const grouped = groupByNotice(bidders);
        const items = found.flatMap((neighbour) => {
          const record = byId.get(neighbour.awardNoticeId);
          const passage = neighbour.passage.trim();
          if (record === undefined || passage === '') {
            return [];
          }
          return [
            {
              ...toAwardFeedItem(record, grouped.get(record.noticeId) ?? []),
              matchScore: clampScore(neighbour.score),
              matchPassage: passage,
              matchCitation: passageCitation(
                passage,
                neighbour.chunkId === null ? undefined : byChunk.get(neighbour.chunkId),
              ),
            },
          ];
        });
        return { items };
      },
    );
  }

  /** The award block of a contract award notice, or null before its body is parsed. */
  async awardBlock(noticeId: string): Promise<TenderAward | null> {
    const [records, bidders] = await Promise.all([
      this.awards.byNoticeIds([noticeId]),
      this.awards.biddersOf([noticeId]),
    ]);
    const [record] = records;
    return record === undefined ? null : toTenderAward(record, bidders);
  }

  private async feedItems(records: readonly AwardRecord[]): Promise<AwardFeedItem[]> {
    const bidders = groupByNotice(
      await this.awards.biddersOf(records.map((record) => record.noticeId)),
    );
    return records.map((record) => toAwardFeedItem(record, bidders.get(record.noticeId) ?? []));
  }
}
