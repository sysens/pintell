import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  countryGroupSchema,
  type FacetCount,
  isSyncedSource,
  NOTICE_SOURCES,
  sectorSchema,
  TENDER_STAGES,
  tenderCategorySchema,
  type TenderFacets,
} from '@pintell/contracts';
import type { z } from 'zod';

import { countryOrNull, textOrNull } from '../catalog/wire.js';
import type { FacetName, FacetRow } from './tender-facets.repository.js';
import type { CountryGroupDefinition } from './tender-filters.js';

function rowsOf(rows: readonly FacetRow[], facet: FacetName): FacetRow[] {
  return rows.filter((row) => row.facet === facet);
}

function counts(rows: readonly FacetRow[], facet: FacetName): Map<string, number> {
  return new Map(
    rowsOf(rows, facet).flatMap((row) => (row.value === null ? [] : [[row.value, row.count]])),
  );
}

function byCount<Bucket extends { readonly value: string; readonly count: number }>(
  buckets: Bucket[],
): Bucket[] {
  return buckets.sort(
    (left, right) => right.count - left.count || left.value.localeCompare(right.value),
  );
}

/** Buckets whose value the enum accepts (a value from an older release is skipped, not sent). */
function enumBuckets<Value extends string>(
  rows: readonly FacetRow[],
  facet: FacetName,
  schema: z.ZodType<Value>,
): { value: Value; count: number; label: null }[] {
  return byCount(
    rowsOf(rows, facet).flatMap((row) => {
      const parsed = schema.safeParse(row.value);
      return parsed.success ? [{ value: parsed.data, count: row.count, label: null }] : [];
    }),
  );
}

function freeBuckets(rows: readonly FacetRow[], facet: FacetName, labelled: boolean): FacetCount[] {
  return byCount(
    rowsOf(rows, facet).flatMap((row) => {
      const value = textOrNull(row.value, 200);
      return value === null
        ? []
        : [{ value, count: row.count, label: labelled ? textOrNull(row.label, 300) : null }];
    }),
  );
}

/**
 * The single facet statement's rows as the contract's shape. Enumerated
 * facets (sources, stages) list every value, zero-counted, so a filter option
 * never disappears between one day and the next (legacy `_source_facets`);
 * a group lists every member country for the same reason.
 */
export function toTenderFacets(
  rows: readonly FacetRow[],
  groups: readonly CountryGroupDefinition[],
): TenderFacets {
  const sources = counts(rows, 'source');
  const stages = counts(rows, 'stage');
  const groupTotals = counts(rows, 'group');
  return {
    total: rowsOf(rows, 'total')[0]?.count ?? 0,
    countries: byCount(
      rowsOf(rows, 'country').flatMap((row) => {
        const value = countryOrNull(row.value);
        return value === null ? [] : [{ value, count: row.count, label: null }];
      }),
    ),
    countryGroups: groups.flatMap((group) => {
      if (!countryGroupSchema.safeParse(group.key).success) {
        return [];
      }
      const members = new Map(
        rowsOf(rows, 'group_country')
          .filter((row) => row.label === group.key && row.value !== null)
          .map((row) => [row.value, row.count]),
      );
      return [
        {
          value: group.key,
          count: groupTotals.get(group.key) ?? 0,
          countries: group.members.map((member) => ({
            value: member,
            count: members.get(member) ?? 0,
            label: null,
            iso2: group.iso2.get(member) ?? null,
          })),
        },
      ];
    }),
    // Every synced bank, zeros included; a funder we do not sync only when a
    // hand-entered notice names one.
    sources: NOTICE_SOURCES.filter(
      (source) => isSyncedSource(source) || (sources.get(source) ?? 0) > 0,
    ).map((source) => ({
      value: source,
      count: sources.get(source) ?? 0,
      label: null,
    })),
    categories: enumBuckets(rows, 'category', tenderCategorySchema),
    subcategories: enumBuckets(rows, 'subcategory', consultingSubcategorySchema),
    audiences: enumBuckets(rows, 'audience', consultingAudienceSchema),
    sectors: enumBuckets(rows, 'sector', sectorSchema),
    noticeTypes: freeBuckets(rows, 'notice_type', false),
    procurementMethods: freeBuckets(rows, 'method', true),
    stages: TENDER_STAGES.map((stage) => ({
      value: stage,
      count: stages.get(stage) ?? 0,
      label: null,
    })),
    languages: freeBuckets(rows, 'language', false),
  };
}
