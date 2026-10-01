import { Inject, Injectable } from '@nestjs/common';
import {
  type CompanyDetail,
  type CompanyDetailQuery,
  companyDetailSchema,
  type CompanyListQuery,
  type CompanyListResponse,
  type CompanyRow,
  companyRowSchema,
} from '@pintell/contracts';
import { companyNameKey } from '@pintell/domain/tenders';
import { z } from 'zod';

import { notFound } from '../../common/errors/app-error.js';
import { buildPage, toLimitOffset } from '../../common/http/pagination.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { cacheKeyOf } from '../catalog/wire.js';
import { type CompanyAggregate, CompaniesRepository } from './companies.repository.js';
import {
  appearanceRow,
  nameKeyFromSlug,
  toBreakdowns,
  toCompanyAward,
  toCompanyRow,
} from './company.mapper.js';
import { CompanyDetailRepository } from './company-detail.repository.js';

/*
 * A roster page aggregates every awarded bid under the filters, so it is
 * cached per query (and its count per filter set) until the next sync bumps
 * the `tenders` tag; the TTL only bounds a cold combination's cost.
 */
const LIST_TTL_SECONDS = 300;
const DETAIL_TTL_SECONDS = 300;
const TAGS = [CACHE_TAGS.tenders] as const;

/** `GET /v1/companies` and `GET /v1/companies/:slug` (L-59). */
@Injectable()
export class CompaniesService {
  constructor(
    private readonly companies: CompaniesRepository,
    private readonly details: CompanyDetailRepository,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  async list(query: CompanyListQuery): Promise<CompanyListResponse> {
    const { page, pageSize, sort, ...rest } = query;
    const filters = {
      nameKey: rest.q === undefined ? undefined : companyNameKey(rest.q),
      country: rest.country,
      category: rest.category,
    };
    const [items, total] = await Promise.all([
      this.cache.getOrLoad(
        {
          namespace: 'companies:list',
          key: cacheKeyOf(query),
          ttlSeconds: LIST_TTL_SECONDS,
          tags: TAGS,
          schema: z.array(companyRowSchema),
        },
        async () =>
          this.rows(await this.companies.page(filters, sort, toLimitOffset({ page, pageSize }))),
      ),
      this.cache.getOrLoad(
        {
          namespace: 'companies:count',
          key: cacheKeyOf(rest),
          ttlSeconds: LIST_TTL_SECONDS,
          tags: TAGS,
          schema: z.number().int().nonnegative(),
        },
        () => this.companies.count(filters),
      ),
    ]);
    return buildPage(items, { page, pageSize }, { total, isEstimate: false });
  }

  /** Roster rows for aggregates, in order, with their websites in one batch (no per-row lookups). */
  async rows(aggregates: readonly CompanyAggregate[]): Promise<CompanyRow[]> {
    const byKey = await this.rowsByKey(aggregates);
    return aggregates.flatMap((row) => byKey.get(row.nameKey) ?? []);
  }

  /** The same rows keyed by name key; names the contract cannot carry are absent. */
  async rowsByKey(aggregates: readonly CompanyAggregate[]): Promise<Map<string, CompanyRow>> {
    const websites = await this.companies.websites(aggregates.map((row) => row.nameKey));
    const siteByKey = new Map(websites.map((row) => [row.nameKey, row]));
    const rows = new Map<string, CompanyRow>();
    for (const aggregate of aggregates) {
      const row = toCompanyRow(aggregate, siteByKey.get(aggregate.nameKey));
      if (row !== null) {
        rows.set(aggregate.nameKey, row);
      }
    }
    return rows;
  }

  detail(slug: string, query: CompanyDetailQuery): Promise<CompanyDetail> {
    return this.cache.getOrLoad(
      {
        namespace: 'companies:detail',
        key: cacheKeyOf({ slug, ...query }),
        ttlSeconds: DETAIL_TTL_SECONDS,
        tags: TAGS,
        schema: companyDetailSchema,
      },
      () => this.loadDetail(slug, query),
    );
  }

  private async loadDetail(slug: string, query: CompanyDetailQuery): Promise<CompanyDetail> {
    const nameKey = nameKeyFromSlug(slug);
    const [aggregates, breakdown, awards, total] = await Promise.all([
      this.companies.byKeys([nameKey]),
      this.details.breakdown(nameKey),
      this.details.awards(nameKey, query.role, toLimitOffset(query)),
      this.details.awardsCount(nameKey, query.role),
    ]);
    if (breakdown.length === 0) {
      throw notFound();
    }
    const [company] = await this.rows(aggregates);
    return {
      company: company ?? (await this.withoutWins(slug, nameKey)),
      ...toBreakdowns(breakdown),
      awards: buildPage(
        awards.map((record) => toCompanyAward(record, nameKey)),
        query,
        { total, isEstimate: false },
      ),
    };
  }

  private async withoutWins(slug: string, nameKey: string): Promise<CompanyRow> {
    const appearance = await this.details.appearance(nameKey);
    if (appearance === null) {
      throw notFound();
    }
    return appearanceRow(slug, appearance);
  }
}
