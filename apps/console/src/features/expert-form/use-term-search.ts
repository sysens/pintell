'use client';

import type { TermListParams } from '@pintell/api-client';
import type { NamedRef, Term, TermKind } from '@pintell/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/query-keys';

import { useExpertFormApi } from './api-context';
import { useDebouncedValue } from './use-debounced-value';

const SEARCH_LIMIT = 20;
const SEARCH_DEBOUNCE_MS = 250;
/** `searchTextSchema` and the term name both stop at 200 characters. */
export const TERM_NAME_MAX = 200;

/** The client-side echo of the server's term key: NFKC, lower case, single spaces. */
export function foldTermName(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part !== '')
    .join(' ');
}

/** The typed name as it would be stored: trimmed, inner whitespace collapsed. */
export function cleanTermName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export type TermOption = { type: 'term'; term: Term } | { type: 'create'; name: string };

export const optionKey = (option: TermOption): string =>
  option.type === 'term' ? `term:${option.term.id}` : 'create';

/**
 * Server-side search of one vocabulary while the menu is open. When neither a result nor
 * a chosen value has the typed name (after folding), the last option adds it.
 */
export function useTermSearch({
  kind,
  text,
  open,
  selected,
  allowCreate,
}: {
  kind: TermKind;
  text: string;
  open: boolean;
  selected: readonly NamedRef[];
  allowCreate: boolean;
}) {
  const api = useExpertFormApi();
  const search = useDebouncedValue(text.trim().slice(0, TERM_NAME_MAX), SEARCH_DEBOUNCE_MS);
  const params: TermListParams =
    search === '' ? { kind, limit: SEARCH_LIMIT } : { kind, q: search, limit: SEARCH_LIMIT };
  const query = useQuery({
    queryKey: queryKeys.terms.list(params),
    queryFn: ({ signal }) => api.terms.list(params, { signal }),
    enabled: open,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const results = query.data?.items ?? [];
  const chosen = new Set(selected.map((item) => item.id));
  const typed = foldTermName(text);
  const options: TermOption[] = results
    .filter((term) => !chosen.has(term.id))
    .map((term) => ({ type: 'term', term }));
  const exact = [...results, ...selected].some((item) => foldTermName(item.name) === typed);
  if (allowCreate && typed !== '' && !exact) {
    options.push({ type: 'create', name: cleanTermName(text) });
  }
  return { options, typed, searching: query.isFetching, error: query.error };
}

/** Get-or-create: two operators adding the same new name still end up with one value. */
export function useCreateTerm(kind: TermKind) {
  const api = useExpertFormApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.terms.getOrCreate({ kind, name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.terms.all });
    },
  });
}
