import {
  bidderRoleSchema,
  type CompanyAward,
  type CompanyDetail,
  type CompanyRow,
  type FacetCount,
  tenderCategorySchema,
} from '@pintell/contracts';
import { companyNameKey, companySlug } from '@pintell/domain/tenders';

import { noticeTitle } from '../catalog/notice-list.js';
import { noticeSourceUrl } from '../catalog/source-urls.js';
import {
  countryList,
  countryOrNull,
  httpUrlOrNull,
  isoDateOrNull,
  moneyOrNull,
  slugOrNull,
  textOrNull,
} from '../catalog/wire.js';
import type { CompanyAggregate, CompanyWebsite } from './companies.repository.js';
import type { Appearance, BreakdownRow, CompanyAwardRecord } from './company-detail.repository.js';

/** `pearl-construction-ltd` → the stored name key `pearl construction ltd`. */
export function nameKeyFromSlug(slug: string): string {
  return slug.replace(/-/g, ' ');
}

/** A roster row, or null for a name whose slug the contract cannot carry. */
export function toCompanyRow(
  aggregate: CompanyAggregate,
  website: CompanyWebsite | undefined,
): CompanyRow | null {
  const slug = slugOrNull(companySlug(aggregate.name));
  if (slug === null) {
    return null;
  }
  const total = aggregate.totalUsd === null ? null : Number(aggregate.totalUsd);
  return {
    slug,
    name: aggregate.name,
    country: countryOrNull(aggregate.country),
    website: httpUrlOrNull(website?.website),
    websiteSource: textOrNull(website?.websiteSource, 200),
    wins: aggregate.wins,
    totalUsd: total !== null && Number.isFinite(total) && total >= 0 ? total : null,
    usdAwards: aggregate.usdAwards,
    firstAwardDate: isoDateOrNull(aggregate.firstAwardDate),
    latestAwardDate: isoDateOrNull(aggregate.latestAwardDate),
  };
}

/** A company that appears on awards but never won one: counted, with no wins. */
export function appearanceRow(slug: string, appearance: Appearance): CompanyRow {
  return {
    slug,
    name: appearance.name,
    country: countryOrNull(appearance.country),
    website: null,
    websiteSource: null,
    wins: 0,
    totalUsd: null,
    usdAwards: 0,
    firstAwardDate: null,
    latestAwardDate: null,
  };
}

/**
 * One award the company appears on. An awarded bid carries its own price (a
 * multi-lot award prices each lot); other roles show the contract the award
 * was signed at. `ownKeys` are every spelling of the company, so it is never
 * listed as its own joint-venture partner.
 */
export function toCompanyAward(
  record: CompanyAwardRecord,
  ownKeys: readonly string[],
): CompanyAward {
  const own =
    record.role === 'awarded'
      ? moneyOrNull(record.price, record.currency ?? record.awardCurrency)
      : null;
  return {
    noticeId: record.noticeId,
    title: noticeTitle({
      id: record.noticeId,
      title: record.title,
      projectName: record.projectName,
    }),
    countries: countryList(record.country, record.countries),
    category: record.category,
    subcategory: record.category === 'consulting' ? record.subcategory : null,
    role: record.role,
    awardDate: isoDateOrNull(record.awardDate),
    contractPrice: own ?? moneyOrNull(record.contractPrice, record.awardCurrency),
    jvPartners: record.jvMembers.filter(
      (member) => member.trim() !== '' && !ownKeys.includes(companyNameKey(member)),
    ),
    sourceUrl: noticeSourceUrl(record.source, record.noticeId, record.contactWebUrl),
  };
}

function byCount<Row extends { readonly count: number; readonly value: string }>(
  rows: Row[],
): Row[] {
  return rows.sort(
    (left, right) => right.count - left.count || left.value.localeCompare(right.value),
  );
}

export function toBreakdowns(
  rows: readonly BreakdownRow[],
): Pick<CompanyDetail, 'byCategory' | 'byCountry' | 'byRole'> {
  const byCategory: CompanyDetail['byCategory'] = [];
  const byCountry: FacetCount[] = [];
  const byRole: CompanyDetail['byRole'] = [];
  for (const row of rows) {
    if (row.value === null) {
      continue;
    }
    if (row.dimension === 'category') {
      const value = tenderCategorySchema.safeParse(row.value);
      if (value.success) {
        byCategory.push({ value: value.data, count: row.count, label: null });
      }
    } else if (row.dimension === 'role') {
      const value = bidderRoleSchema.safeParse(row.value);
      if (value.success) {
        byRole.push({ value: value.data, count: row.count, label: null });
      }
    } else {
      const country = countryOrNull(row.value);
      if (country !== null) {
        byCountry.push({ value: country, count: row.count, label: null });
      }
    }
  }
  return {
    byCategory: byCount(byCategory),
    byCountry: byCount(byCountry),
    byRole: byCount(byRole),
  };
}
