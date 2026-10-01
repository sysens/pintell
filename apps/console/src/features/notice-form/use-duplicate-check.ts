'use client';

import type { ManualNoticeDuplicatesParams } from '@pintell/api-client';
import {
  isNumberedSource,
  noticeIdForBankNumber,
  type ManualNoticeDuplicatesResponse,
  type NoticeSource,
} from '@pintell/contracts';
import { skipToken, useQuery } from '@tanstack/react-query';

import { useDebouncedValue } from '@/features/expert-form/use-debounced-value';
import { queryKeys } from '@/lib/api/query-keys';

import { useNoticeFormApi } from './api-context';

const CHECK_DEBOUNCE_MS = 350;
/** Shorter titles ("Audit", "Roads") match too much to be worth a warning. */
const MIN_TITLE_LENGTH = 5;
const MAX_TITLE_LENGTH = 1000;

export type NoticeMatch = ManualNoticeDuplicatesResponse['matches'][number];

export type DuplicateCheck =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'clear'; candidateId: string | null }
  | {
      status: 'found';
      matches: readonly NoticeMatch[];
      candidateId: string | null;
      /** A notice already holds the id this one would take: the API refuses to save it. */
      blocking: boolean;
    }
  | { status: 'failed'; error: Error; retry: () => void };

/**
 * What is worth asking about: a title of five characters or more, and a bank number the
 * chosen bank could have issued. Null when neither is there.
 */
export function duplicateParams(
  title: string,
  source: NoticeSource,
  bankNumber: string,
  excludeId: string | null,
): ManualNoticeDuplicatesParams | null {
  const q = title.trim();
  const number = bankNumber.trim();
  const params: ManualNoticeDuplicatesParams = { source };
  if (q.length >= MIN_TITLE_LENGTH && q.length <= MAX_TITLE_LENGTH) {
    params.q = q;
  }
  if (isNumberedSource(source) && number !== '' && noticeIdForBankNumber(source, number) !== null) {
    params.number = number;
  }
  if (params.q === undefined && params.number === undefined) {
    return null;
  }
  if (excludeId !== null) {
    params.excludeId = excludeId;
  }
  return params;
}

/**
 * Looks for notices the one being typed may repeat, while the operator types: the exact id
 * it would take (which blocks saving), the same bid reference or a similar title (which
 * only warn). The notice being edited is excluded from its own check.
 */
export function useNoticeDuplicateCheck({
  title,
  source,
  bankNumber,
  excludeId,
}: {
  title: string;
  source: NoticeSource;
  bankNumber: string;
  excludeId: string | null;
}): DuplicateCheck {
  const api = useNoticeFormApi();
  const current = duplicateParams(title, source, bankNumber, excludeId);
  const settledTitle = useDebouncedValue(title, CHECK_DEBOUNCE_MS);
  const settledNumber = useDebouncedValue(bankNumber, CHECK_DEBOUNCE_MS);
  const params = duplicateParams(settledTitle, source, settledNumber, excludeId);
  const query = useQuery({
    queryKey: queryKeys.notices.duplicates(params ?? {}),
    queryFn:
      params === null ? skipToken : ({ signal }) => api.notices.duplicates(params, { signal }),
    staleTime: 10_000,
  });

  if (current === null) {
    return { status: 'idle' };
  }
  if (settledTitle !== title || settledNumber !== bankNumber || params === null) {
    return { status: 'checking' };
  }
  // A background refetch keeps the answer on screen; only a new question shows "checking".
  if (query.data !== undefined) {
    const { matches, candidateId } = query.data;
    return matches.length === 0
      ? { status: 'clear', candidateId }
      : {
          status: 'found',
          matches,
          candidateId,
          blocking: matches.some((match) => match.matchedOn.includes('id')),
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
