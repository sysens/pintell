import type { ChatSource, SearchResult } from '@pintell/contracts';

import { routes } from '@/lib/routes';

import { citationKey, type DockedCitation } from './dock-store';

type Cited = Pick<
  ChatSource | SearchResult,
  'title' | 'noticeId' | 'page' | 'snippet' | 'citation'
> & {
  sourceType: ChatSource['type'];
};

/** A chat source in the shape the dock and the badges share. */
export function fromChatSource(source: ChatSource): Cited {
  return { ...source, sourceType: source.type };
}

/** The dock entry for a passage, or null for a record (a live tender row has no passage to open). */
export function toDocked(cited: Cited): DockedCitation | null {
  if (cited.citation.kind === 'record') {
    return null;
  }
  return {
    key: citationKey(cited.citation),
    title: cited.title,
    sourceType: cited.sourceType,
    noticeId: cited.noticeId,
    page: cited.page,
    snippet: cited.snippet,
    citation: cited.citation,
  };
}

/**
 * Where a record citation leads: the tender it names, or — for an aggregate
 * such as "open tenders in this scope" — the open tender list.
 */
export function recordHref(noticeId: string | null): string {
  return noticeId === null ? `${routes.tenders}?stage=open` : routes.tenderById(noticeId);
}

export type { Cited };
