'use client';

import type { ExpertFacet, TermKind } from '@pintell/contracts';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { toFacetQuery, type DirectoryFilters, type VocabularyFacet } from './directory-params';
import { rememberNames } from './term-names';

/** The taxonomy changes only when an operator edits categories, which refreshes it. */
const TAXONOMY_STALE_MS = 5 * 60_000;

/** Families, roles and active categories (`GET /v1/experts/taxonomy`). */
export function useTaxonomy() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.experts.taxonomy,
    queryFn: ({ signal }) => api.experts.taxonomy({ signal }),
    staleTime: TAXONOMY_STALE_MS,
  });
}

export interface FacetRequest {
  /** Type-ahead text narrowing the facet's own values. */
  contains?: string;
  limit?: number;
  enabled?: boolean;
}

/**
 * One facet's values with their counts under the other filters. Every name that comes
 * back is remembered, so a value chosen here keeps its name after the list narrows.
 */
export function useFacet(
  facet: ExpertFacet,
  filters: DirectoryFilters,
  { contains, limit, enabled = true }: FacetRequest = {},
) {
  const api = useApi();
  const query = toFacetQuery(filters, facet, contains, limit);
  return useQuery({
    queryKey: queryKeys.experts.facet(facet, query),
    queryFn: async ({ signal }) => {
      const response = await api.experts.facet(facet, query, { signal });
      rememberNames(facet, response.items);
      return response;
    },
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** The vocabulary each facet's values come from (companies, schools and issuers are organizations). */
const FACET_KINDS: Readonly<Record<VocabularyFacet, TermKind>> = {
  job: 'job',
  skill: 'skill',
  language: 'language',
  company: 'organization',
  region: 'region',
  institution: 'organization',
  organization: 'organization',
  certificate: 'certificate',
  issuer: 'organization',
};

/**
 * Names of chosen values the facet no longer lists (no expert matches them under the other
 * filters, or they are past its limit), read by id (legacy facet `id=`) and remembered.
 */
export function useTermNames(facet: VocabularyFacet, ids: readonly string[]) {
  const api = useApi();
  const query = { kind: FACET_KINDS[facet], id: [...ids] };
  return useQuery({
    queryKey: queryKeys.terms.list(query),
    queryFn: async ({ signal }) => {
      const response = await api.console.terms.list(query, { signal });
      rememberNames(
        facet,
        response.items.map((term) => ({ value: term.id, name: term.name })),
      );
      return response;
    },
    enabled: ids.length > 0,
  });
}
