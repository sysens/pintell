import { Inject, Injectable } from '@nestjs/common';
import {
  type PartnersResponse,
  partnersResponseSchema,
  type PartnerSuggestion,
} from '@pintell/contracts';
import { canonicalCountry, COUNTRY_GROUPS } from '@pintell/domain/tenders';
import { neighbourEligibility } from '@pintell/search';

import { notFound } from '../../common/errors/app-error.js';
import { CACHE_TAGS } from '../../infrastructure/cache/cache-keys.js';
import { CacheService } from '../../infrastructure/cache/cache.service.js';
import { NoticeCatalogRepository, type NoticeRef } from '../catalog/notice-catalog.repository.js';
import { countryList } from '../catalog/wire.js';
import { CompaniesRepository } from './companies.repository.js';
import { CompaniesService } from './companies.service.js';
import { toCompanyAward } from './company.mapper.js';
import {
  type EvidenceRecord,
  type PartnerScope,
  PartnersRepository,
} from './partners.repository.js';

/** Suggestions depend on the archive only, so they are shared by every member until the next sync. */
const PARTNERS_TTL_SECONDS = 600;

/**
 * The tender's line of work and region, or null when no honest suggestion
 * can be made. The line of work follows the similar-awards rule
 * (`neighbourEligibility`): an unclassified tender, or consulting without a
 * specific sub-direction, has no line of work to match on — consulting is a
 * container for unrelated trades, and "an audit firm for a seismic survey"
 * is not a partner suggestion.
 */
export function partnerScope(notice: NoticeRef): PartnerScope | null {
  const eligibility = neighbourEligibility(notice.category, notice.subcategory);
  const countries = [
    ...new Set(countryList(notice.country, notice.countries).map(canonicalCountry)),
  ];
  if (!eligibility.eligible || countries.length === 0) {
    return null;
  }
  const region = new Set(countries);
  for (const members of Object.values(COUNTRY_GROUPS)) {
    if (members.some((member) => region.has(member.name))) {
      members.forEach((member) => region.add(member.name));
    }
  }
  return {
    tenderId: notice.id,
    category: eligibility.scope.category,
    subcategory: eligibility.scope.subcategory,
    countries,
    region: [...region],
  };
}

function groupByKey(rows: readonly EvidenceRecord[]): Map<string, EvidenceRecord[]> {
  const grouped = new Map<string, EvidenceRecord[]>();
  for (const row of rows) {
    grouped.set(row.nameKey, [...(grouped.get(row.nameKey) ?? []), row]);
  }
  return grouped;
}

/** `GET /v1/tenders/:id/partners` — joint-venture partner suggestions (L-63). */
@Injectable()
export class PartnersService {
  constructor(
    private readonly catalog: NoticeCatalogRepository,
    private readonly partners: PartnersRepository,
    private readonly companies: CompaniesRepository,
    private readonly roster: CompaniesService,
    @Inject(CacheService) private readonly cache: Pick<CacheService, 'getOrLoad'>,
  ) {}

  async suggest(
    tenderId: string,
    limit: number,
    now: Date = new Date(),
  ): Promise<PartnersResponse> {
    const notice = await this.catalog.findRef(tenderId);
    if (notice === null) {
      throw notFound();
    }
    const scope = partnerScope(notice);
    if (scope === null) {
      return { items: [] };
    }
    const today = now.toISOString().slice(0, 10);
    return this.cache.getOrLoad(
      {
        namespace: 'companies:partners',
        key: { tenderId, limit, today },
        ttlSeconds: PARTNERS_TTL_SECONDS,
        tags: [CACHE_TAGS.tenders],
        schema: partnersResponseSchema,
      },
      async () => ({ items: await this.load(scope, today, limit) }),
    );
  }

  private async load(
    scope: PartnerScope,
    today: string,
    limit: number,
  ): Promise<PartnerSuggestion[]> {
    const candidates = await this.partners.candidates(scope, today, limit);
    const keys = candidates.map((candidate) => candidate.nameKey);
    const [aggregates, evidence, spellings] = await Promise.all([
      this.companies.byKeys(keys),
      this.partners.evidence(scope, keys),
      this.companies.keysOfFirms(keys),
    ]);
    const rows = await this.roster.rowsByKey(aggregates);
    const proofs = groupByKey(evidence);
    return candidates.flatMap((candidate) => {
      const company = rows.get(candidate.nameKey);
      const awards = proofs.get(candidate.nameKey) ?? [];
      if (company === undefined || awards.length === 0) {
        return [];
      }
      return [
        {
          company,
          sameCategoryWins: candidate.sameCategoryWins,
          sameCountryWins: candidate.sameCountryWins,
          evidence: awards.map((award) =>
            toCompanyAward(award, spellings.get(candidate.nameKey) ?? [candidate.nameKey]),
          ),
        },
      ];
    });
  }
}
