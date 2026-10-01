import { tenderCategorySchema, type TenderCategory } from '@pintell/contracts';
import { z } from 'zod';

import { routes } from '@/lib/routes';

import type { SearchParamsInput } from '../tenders/filters';

export interface SearchState {
  /** Null until a query of at least two characters was submitted. */
  query: string | null;
  category: TenderCategory | null;
}

const querySchema = z.string().trim().min(2).max(500);

function first(raw: string | string[] | undefined): string | undefined {
  return Array.isArray(raw) ? raw[0] : raw;
}

/** The search page state from the URL: `?q=…&category=…`, invalid parts dropped. */
export function parseSearchState(params: SearchParamsInput | URLSearchParams): SearchState {
  const read = (key: string): string | undefined =>
    params instanceof URLSearchParams ? (params.get(key) ?? undefined) : first(params[key]);
  const query = querySchema.safeParse(read('q'));
  const category = tenderCategorySchema.safeParse(read('category'));
  return {
    query: query.success ? query.data : null,
    category: category.success && category.data !== 'unknown' ? category.data : null,
  };
}

/** Locale-free href of a search state. */
export function searchHref(state: SearchState): string {
  const query = new URLSearchParams();
  if (state.query !== null) {
    query.set('q', state.query);
  }
  if (state.category !== null) {
    query.set('category', state.category);
  }
  const search = query.toString();
  return search === '' ? routes.search : `${routes.search}?${search}`;
}
