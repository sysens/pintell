import { Injectable } from '@nestjs/common';
import {
  type Expert,
  type ExpertDirectoryCard,
  type ExpertDirectoryFacetQuery,
  type ExpertDirectoryQuery,
  type ExpertFacet,
  type ExpertFacetResponse,
  expertFacetResponseSchema,
  type ExpertListResponse,
  expertListResponseSchema,
  expertSchema,
  type ExpertTaxonomy,
  expertTaxonomySchema,
  type Locale,
} from '@pintell/contracts';
import type { ObjectStore } from '@pintell/documents/storage';

import { notFound } from '../../common/errors/app-error.js';
import { buildPage, toLimitOffset } from '../../common/http/pagination.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { InjectObjectStore } from '../../infrastructure/storage/storage.module.js';
import { isUuid } from '../member/active-organization.js';
import { cacheKeyOf } from '../member/cache-key.js';
import { DirectoryRepository } from './directory.repository.js';
import { expertConditions } from './expert-filters.js';
import { ExpertProfileRepository } from './expert-profile.repository.js';
import { referencedTerms, toExpert } from './expert-profile-view.js';
import { type CardBase, type CardParts, localized, nameIn, toCards } from './expert-view.js';
import { FacetsRepository } from './facets.repository.js';

/** The directory changes when an operator edits it; the `experts` tag is bumped then. */
const DIRECTORY_TTL_SECONDS = 300;
/** Photo links outlive the cached page that carries them. */
const PHOTO_LINK_SECONDS = 3600;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * The expert directory for members (L-55): list with every legacy filter,
 * facet counts under the other filters, one profile, the taxonomy. Read-only
 * here; the console owns writes. Cached per filter set and locale.
 */
@Injectable()
export class ExpertsService {
  constructor(
    private readonly directory: DirectoryRepository,
    private readonly profiles: ExpertProfileRepository,
    private readonly facets: FacetsRepository,
    private readonly cache: CacheService,
    @InjectObjectStore() private readonly store: ObjectStore,
  ) {}

  list(query: ExpertDirectoryQuery, locale: Locale): Promise<ExpertListResponse> {
    return this.cache.getOrLoad(
      {
        namespace: 'experts:list',
        key: cacheKeyOf({ ...query, locale }),
        ttlSeconds: DIRECTORY_TTL_SECONDS,
        tags: [CACHE_TAGS.experts],
        schema: expertListResponseSchema,
      },
      async () => {
        const conditions = expertConditions(query);
        const { limit, offset } = toLimitOffset(query);
        const [bases, total] = await Promise.all([
          this.directory.page(conditions, { sort: query.sort, limit, offset, locale }),
          this.directory.count(conditions),
        ]);
        return buildPage(await this.cards(bases), query, { total, isEstimate: false });
      },
    );
  }

  facet(
    facet: ExpertFacet,
    query: ExpertDirectoryFacetQuery,
    locale: Locale,
  ): Promise<ExpertFacetResponse> {
    return this.cache.getOrLoad(
      {
        namespace: 'experts:facet',
        key: cacheKeyOf({ ...query, facet, locale }),
        ttlSeconds: DIRECTORY_TTL_SECONDS,
        tags: [CACHE_TAGS.experts],
        schema: expertFacetResponseSchema,
      },
      async () => {
        const rows = await this.facets.facet(facet, expertConditions(query, facet), {
          locale,
          contains: query.contains,
          limit: query.limit,
          values: query.id,
        });
        return {
          facet,
          items: rows.map((row) => ({ value: row.value, name: row.name, count: row.count })),
        };
      },
    );
  }

  detail(expertId: string, locale: Locale): Promise<Expert> {
    if (!isUuid(expertId)) {
      return Promise.reject(notFound());
    }
    return this.cache.getOrLoad(
      {
        namespace: 'experts:detail',
        key: { expertId, locale },
        ttlSeconds: DIRECTORY_TTL_SECONDS,
        tags: [CACHE_TAGS.experts],
        schema: expertSchema,
      },
      async () => {
        const head = await this.profiles.head(expertId);
        if (head === null) {
          throw notFound();
        }
        const [rows, parts, photoUrl] = await Promise.all([
          this.profiles.rows(expertId),
          this.directory.parts([expertId]),
          head.photoKey === null ? Promise.resolve(null) : this.photoLink(head.photoKey),
        ]);
        const names = await this.profiles.termNames(referencedTerms(rows));
        const category =
          head.categoryNameEn === null
            ? null
            : {
                id: head.categoryId,
                name: nameIn(
                  {
                    nameEn: head.categoryNameEn,
                    nameUz: head.categoryNameUz ?? '',
                    nameRu: head.categoryNameRu ?? '',
                  },
                  locale,
                ),
              };
        return toExpert({
          head,
          rows,
          names,
          category,
          roles: parts.roles,
          photoUrl,
          today: today(),
        });
      },
    );
  }

  taxonomy(locale: Locale): Promise<ExpertTaxonomy> {
    return this.cache.getOrLoad(
      {
        namespace: 'experts:taxonomy',
        key: locale,
        ttlSeconds: DIRECTORY_TTL_SECONDS,
        tags: [CACHE_TAGS.experts],
        schema: expertTaxonomySchema,
      },
      async () => {
        const [types, categories] = await Promise.all([
          this.facets.taxonomy(),
          this.facets.categories(),
        ]);
        const familyRows = types.filter((row) => row.parentSlug === null);
        return {
          families: familyRows.map((family) => ({
            slug: family.slug,
            name: localized(family),
            roles: types
              .filter((row) => row.parentSlug === family.slug)
              .map((role) => ({
                slug: role.slug,
                name: localized(role),
                expertCount: role.expertCount,
              })),
          })),
          categories: categories.map((category) => ({
            id: category.id,
            name: nameIn(category, locale),
            expertCount: category.expertCount,
          })),
        };
      },
    );
  }

  /** Cards for directory rows, in their order (also used by the tender panel). */
  async cards(bases: readonly CardBase[]): Promise<ExpertDirectoryCard[]> {
    return (await this.cardsWithParts(bases)).cards;
  }

  /**
   * The cards and the rows they were built from: an expert search holds a
   * position against every engagement and degree, which a card only sums up.
   */
  async cardsWithParts(
    bases: readonly CardBase[],
  ): Promise<{ readonly cards: ExpertDirectoryCard[]; readonly parts: CardParts }> {
    const [parts, links] = await Promise.all([
      this.directory.parts(bases.map((base) => base.id)),
      this.photoLinks(bases),
    ]);
    return { cards: toCards(bases, parts, (key) => links.get(key) ?? null, today()), parts };
  }

  private async photoLinks(bases: readonly CardBase[]): Promise<Map<string, string>> {
    const keys = [
      ...new Set(bases.flatMap((base) => (base.photoKey === null ? [] : [base.photoKey]))),
    ];
    const links = await Promise.all(
      keys.map(async (key) => [key, await this.photoLink(key)] as const),
    );
    return new Map(links);
  }

  /** Presigning is a local signature, no request to storage. */
  private photoLink(key: string): Promise<string> {
    return this.store.presignDownload(key, {
      filename: 'photo',
      expiresInSeconds: PHOTO_LINK_SECONDS,
    });
  }
}
