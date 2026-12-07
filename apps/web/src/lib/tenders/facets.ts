import {
  consultingAudienceSchema,
  consultingSubcategorySchema,
  noticeSourceSchema,
  sectorSchema,
  tenderCategorySchema,
  tenderStageSchema,
} from '@pintell/contracts';
import type { z } from 'zod';

import type { TenderQuery } from './filters';

/** The sidebar groups, in display order. */
export const FACET_KEYS = [
  'stage',
  'source',
  'countryGroup',
  'country',
  'sector',
  'category',
  'subcategory',
  'audience',
  'noticeType',
  'procurementMethod',
] as const;
export type FacetKey = (typeof FACET_KEYS)[number];

/** Groups whose filter takes one value: checking another option replaces the first. */
export const SINGLE_VALUE_FACETS: readonly FacetKey[] = ['countryGroup', 'audience'];

/** The values a schema accepts, typed; the rest are dropped. */
export function validValues<T>(values: readonly string[], schema: z.ZodType<T>): T[] {
  return values.flatMap((value) => {
    const result = schema.safeParse(value);
    return result.success ? [result.data] : [];
  });
}

/**
 * For a one-value group: the option just checked. The facet control reports
 * the whole selection, so checking a second option yields [current, new] and
 * unchecking the current one yields [].
 */
export function newest(values: readonly string[], current: string | undefined): string | undefined {
  return values.find((value) => value !== current);
}

/**
 * The change to the list state when a facet group's selection becomes
 * `values`. Picking a bidder type implies consulting, the only sector that
 * has one; the consulting rule in `updateTenderQuery` handles the reverse.
 */
export function facetPatch(
  query: TenderQuery,
  key: FacetKey,
  values: readonly string[],
): Partial<TenderQuery> {
  switch (key) {
    case 'stage': {
      const stage = validValues(values, tenderStageSchema);
      // The feed is open opportunities: any other status choice is the archive's.
      if (query.focus) {
        return stage.length === 1 && stage[0] === 'open' ? {} : { focus: false, stage };
      }
      return { stage };
    }
    case 'source':
      return { source: validValues(values, noticeSourceSchema) };
    case 'countryGroup':
      return { countryGroup: newest(values, query.countryGroup) };
    case 'country':
      return { country: [...values] };
    case 'sector':
      return { sector: validValues(values, sectorSchema) };
    case 'category':
      return { category: validValues(values, tenderCategorySchema) };
    case 'subcategory':
      return { subcategory: validValues(values, consultingSubcategorySchema) };
    case 'audience': {
      const audience = validValues(
        [newest(values, query.audience) ?? ''],
        consultingAudienceSchema,
      )[0];
      const category =
        query.category.includes('consulting') || audience === undefined
          ? query.category
          : [...query.category, 'consulting' as const];
      return { audience, category };
    }
    case 'noticeType':
      return { noticeType: [...values] };
    case 'procurementMethod':
      return { procurementMethod: [...values] };
  }
}

/** The values a group has selected in a list state. */
export function selectedValues(query: TenderQuery, key: FacetKey): string[] {
  switch (key) {
    case 'countryGroup':
      return query.countryGroup === undefined ? [] : [query.countryGroup];
    case 'audience':
      return query.audience === undefined ? [] : [query.audience];
    case 'stage':
    case 'source':
    case 'country':
    case 'sector':
    case 'category':
    case 'subcategory':
    case 'noticeType':
    case 'procurementMethod':
      return [...query[key]];
  }
}
