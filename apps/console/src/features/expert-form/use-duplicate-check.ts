'use client';

import type { ExpertMatchParams } from '@pintell/api-client';
import { httpUrlSchema, type ExpertMatchResponse } from '@pintell/contracts';
import { skipToken, useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/api/query-keys';

import { useExpertFormApi } from './api-context';
import { useDebouncedValue } from './use-debounced-value';

const MATCH_DEBOUNCE_MS = 350;
const MIN_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 200;

export type ExpertMatch = ExpertMatchResponse['matches'][number];

export type DuplicateCheck =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'clear' }
  /** `blocking`: one of them has the same LinkedIn profile, which saving refuses. */
  | { status: 'found'; matches: readonly ExpertMatch[]; blocking: boolean }
  | { status: 'failed'; error: Error; retry: () => void };

/** What is worth asking about: a name of three characters or more, or a valid http(s) URL. */
export function matchParams(
  fullName: string,
  linkedinUrl: string,
  excludeId: string | null,
): ExpertMatchParams | null {
  const name = fullName.trim();
  const link = linkedinUrl.trim();
  const params: ExpertMatchParams = {};
  if (name.length >= MIN_NAME_LENGTH && name.length <= MAX_NAME_LENGTH) {
    params.fullName = name;
  }
  if (link !== '' && httpUrlSchema.safeParse(link).success) {
    params.linkedinUrl = link;
  }
  if (params.fullName === undefined && params.linkedinUrl === undefined) {
    return null;
  }
  if (excludeId !== null) {
    params.excludeId = excludeId;
  }
  return params;
}

/**
 * Looks for an existing expert with the same folded name or canonical LinkedIn URL while
 * the operator types. The same profile is a duplicate the database refuses, so the form
 * says it first; the same name only warns, since two experts can share one. The expert
 * being edited is excluded from its own check.
 */
export function useDuplicateCheck({
  fullName,
  linkedinUrl,
  excludeId,
}: {
  fullName: string;
  linkedinUrl: string;
  excludeId: string | null;
}): DuplicateCheck {
  const api = useExpertFormApi();
  const current = matchParams(fullName, linkedinUrl, excludeId);
  const settledName = useDebouncedValue(fullName, MATCH_DEBOUNCE_MS);
  const settledLink = useDebouncedValue(linkedinUrl, MATCH_DEBOUNCE_MS);
  const params = matchParams(settledName, settledLink, excludeId);
  const query = useQuery({
    queryKey: queryKeys.experts.match(params ?? {}),
    queryFn: params === null ? skipToken : ({ signal }) => api.experts.match(params, { signal }),
    staleTime: 10_000,
  });

  if (current === null) {
    return { status: 'idle' };
  }
  const settling = settledName !== fullName || settledLink !== linkedinUrl;
  if (settling || params === null) {
    return { status: 'checking' };
  }
  // A background refetch keeps the answer on screen; only a new question shows "checking".
  if (query.data !== undefined) {
    return query.data.matches.length === 0
      ? { status: 'clear' }
      : {
          status: 'found',
          matches: query.data.matches,
          blocking: query.data.matches.some((match) => match.matchedOn.includes('linkedin')),
        };
  }
  if (query.isError) {
    return {
      status: 'failed',
      error: query.error,
      retry: () => {
        void query.refetch();
      },
    };
  }
  return { status: 'checking' };
}
