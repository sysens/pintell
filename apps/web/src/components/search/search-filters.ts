import {
  type ChunkSourceType,
  chunkSourceTypeSchema,
  type ConsultingSubcategory,
  consultingSubcategorySchema,
} from '@pintell/contracts';

import { searchHref, type SearchState } from '@/lib/search/params';
import type { SearchParamsInput } from '@/lib/tenders/filters';

/** The legacy search's narrower filters (`subcategory`, `source_type`), beside query and sector. */
export interface SearchFilters {
  /** Only with the consulting sector: no other sector carries one. */
  subcategory: ConsultingSubcategory | null;
  sourceType: ChunkSourceType | null;
}

export const NO_SEARCH_FILTERS: SearchFilters = { subcategory: null, sourceType: null };

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

/** `?subcategory=…&source=…`, invalid parts dropped, a subcategory without its sector too. */
export function parseSearchFilters(
  params: SearchParamsInput | URLSearchParams,
  state: SearchState,
): SearchFilters {
  const read = (key: string): string | undefined =>
    params instanceof URLSearchParams ? (params.get(key) ?? undefined) : first(params[key]);
  const subcategory = consultingSubcategorySchema.safeParse(read('subcategory'));
  const sourceType = chunkSourceTypeSchema.safeParse(read('source'));
  return {
    subcategory: subcategory.success && state.category === 'consulting' ? subcategory.data : null,
    sourceType: sourceType.success ? sourceType.data : null,
  };
}

/** Locale-free href of a search with its filters. */
export function filteredSearchHref(state: SearchState, filters: SearchFilters): string {
  const base = searchHref(state);
  const extra = new URLSearchParams();
  if (filters.subcategory !== null && state.category === 'consulting') {
    extra.set('subcategory', filters.subcategory);
  }
  if (filters.sourceType !== null) {
    extra.set('source', filters.sourceType);
  }
  const suffix = extra.toString();
  if (suffix === '') {
    return base;
  }
  return `${base}${base.includes('?') ? '&' : '?'}${suffix}`;
}
