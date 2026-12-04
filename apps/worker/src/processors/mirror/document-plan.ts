import type { DocumentState, IfiDocument } from '@ifi/contracts';
import { UNOPENED_ARCHIVE_PREFIX } from '@pintell/contracts';
import { normaliseUrl, urlKey } from '@pintell/documents/fetch';

import type {
  DocumentInsert,
  DocumentRef,
  DocumentTextWrite,
  DocumentUpdate,
  LinkWrite,
  LocalDocument,
  LocalLink,
  ResolvedDocument,
} from './store.js';

/**
 * Documents keep Pintell's ids (docs/MIRROR.md, "Documents"). A feed document
 * is matched to a stored public row by the aggregator id already recorded on
 * it, by its own id (the aggregator imported Pintell's rows with their ids),
 * by its URL's hash, or — for a captured file, which has no URL — by the
 * SHA-256 of its bytes. Only a document Pintell has never seen gets a new row,
 * under the aggregator's UUIDv7. An organization's upload is never a candidate.
 */
export function documentRef(feed: IfiDocument): DocumentRef {
  return {
    ifiId: feed.id,
    urlHash: feed.url === null ? null : urlKey(feed.url),
    sha256: feed.sha256,
  };
}

/** Marks a stored archive no reader opened, so `noTextReason` says `archive` as the harvest's does. */
const ARCHIVE_NOTE = `${UNOPENED_ARCHIVE_PREFIX}as the IFI Aggregator recorded it`;

/**
 * The columns the aggregator owns. Not here: `storage_key` (Pintell's bucket),
 * the owner and uploader (null for public rows), `source_key` and
 * `source_version` (the capture's own identity), and the retry bookkeeping,
 * except that a mirrored row never waits in Pintell's harvest queue.
 */
function metadata(feed: IfiDocument): DocumentUpdate {
  return {
    ifiId: feed.id,
    kind: feed.kind,
    status: feed.status,
    contentType: feed.contentType?.slice(0, 200) ?? null,
    format: feed.format,
    sizeBytes: feed.sizeBytes,
    filename: feed.filename,
    title: feed.title,
    pageCount: feed.pageCount,
    hasTextLayer: feed.hasTextLayer,
    textChars: feed.textChars,
    sha256: feed.sha256,
    fetchedAt: feed.fetchedAt === null ? null : new Date(feed.fetchedAt),
    lastError: feed.noTextReason === 'archive' ? ARCHIVE_NOTE : null,
    nextAttemptAt: null,
  };
}

export type DocumentPlan =
  | { readonly action: 'insert'; readonly id: string; readonly row: DocumentInsert }
  | { readonly action: 'update'; readonly id: string; readonly set: DocumentUpdate }
  | { readonly action: 'conflict'; readonly reason: string };

export function planDocument(feed: IfiDocument, resolved: ResolvedDocument | null): DocumentPlan {
  if (resolved !== null) {
    const { local } = resolved;
    // Bytes stored under the old digest are another version of the file: the
    // next read copies the new ones (docs/MIRROR.md, "Document bytes").
    const stale = local.storageKey !== null && local.sha256 !== feed.sha256;
    return {
      action: 'update',
      id: local.id,
      set: stale ? { ...metadata(feed), storageKey: null } : metadata(feed),
    };
  }
  const url = feed.url === null ? null : normaliseUrl(feed.url);
  const urlHash = feed.url === null ? null : urlKey(feed.url);
  if (feed.origin === 'mirrored' && (url === null || urlHash === null)) {
    return { action: 'conflict', reason: 'a mirrored document without an absolute URL' };
  }
  return {
    action: 'insert',
    id: feed.id,
    row: {
      ...metadata(feed),
      id: feed.id,
      url,
      urlHash,
      origin: feed.origin,
      // A captured row is identified by its source key (`documents_source_key_iff_captured`).
      sourceKey: feed.origin === 'captured' ? `ifi:${feed.id}` : null,
    },
  };
}

/** The text to store for a document state; null when nothing was extracted. */
export function textWrite(state: DocumentState): DocumentTextWrite | null {
  if (state.text === null || state.text.text === '') {
    return null;
  }
  return {
    text: withoutNul(state.text.text),
    truncated: state.text.truncated,
    spans: state.text.spans.map((span) => ({ ...span, text: withoutNul(span.text) })),
  };
}

/** Postgres text cannot hold NUL: one in a feed span failed every pull (2026-12-03). */
function withoutNul(value: string): string {
  return value.replaceAll('\u0000', '');
}

/**
 * Whether the stored text is another version than the feed's: different
 * bytes, a different length, or a text where there is none (or the reverse).
 * Replacing an identical text and its line index would cost a rewrite of
 * thousands of span rows on every replayed batch.
 */
export function textChanged(state: DocumentState, local: LocalDocument | null): boolean {
  const wanted = textWrite(state) !== null;
  if (local === null) {
    return wanted;
  }
  return (
    local.sha256 !== state.sha256 || local.textChars !== state.textChars || local.hasText !== wanted
  );
}

/**
 * Source keys of files Pintell puts on a notice itself, which the feed never
 * lists: an operator's console upload. EBRD's ECEPP section files are the
 * feed's since the IFI Aggregator captures them (2026-12): a stored `ebrd:` row
 * whose bytes the feed lists is matched by SHA-256 and stays linked; one the
 * feed no longer lists leaves the notice like any feed document.
 */
const PINTELL_HELD_KEYS = ['console:'] as const;

/** Whether the feed may unlink a document from a notice it no longer lists it on. */
export function feedMayUnlink(owner: string | null, sourceKey: string | null): boolean {
  if (owner !== null) {
    // An organization's upload is never the feed's.
    return false;
  }
  return sourceKey === null || !PINTELL_HELD_KEYS.some((prefix) => sourceKey.startsWith(prefix));
}

export interface FeedLink {
  readonly documentId: string;
  readonly kind: LinkWrite['kind'];
  readonly linkText: string | null;
}

/**
 * The link changes that make a notice's stored links match the feed's list.
 * Removals are limited to links the feed owns (`LocalLink.removable`) and to
 * notices the feed owns: an operator's manual notice keeps every link an
 * operator added, and an organization's upload is never unlinked.
 */
export function planLinks(
  feed: readonly FeedLink[],
  local: readonly LocalLink[],
  removalsAllowed: boolean,
): { readonly upsert: LinkWrite[]; readonly remove: string[] } {
  const stored = new Map(local.map((link) => [link.documentId, link]));
  const wanted = new Map(feed.map((link) => [link.documentId, link]));
  const upsert = [...wanted.values()]
    .map((link) => ({ ...link, linkText: link.linkText?.slice(0, 500) ?? null }))
    .filter((link) => {
      const current = stored.get(link.documentId);
      return current?.kind !== link.kind || current.linkText !== link.linkText;
    });
  const remove = removalsAllowed
    ? local
        .filter((link) => link.removable && !wanted.has(link.documentId))
        .map((link) => link.documentId)
    : [];
  return { upsert, remove };
}
