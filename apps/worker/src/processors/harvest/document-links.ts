import { type DocumentKind, moreSpecificKind } from '@pintell/contracts';
import { hostKey, HostThrottle, normaliseUrl, urlKey } from '@pintell/documents/fetch';
import { extractNoticeLinks, htmlToText } from '@pintell/domain/tenders';

/** A document to register (or recognise) by its normalised URL. */
export interface LinkRegistration {
  readonly url: string;
  readonly urlHash: string;
  readonly kind: DocumentKind;
  /** The borrower's words that introduced the link (notice_documents.link_text). */
  readonly context: string | null;
}

/** A link described once as the ToR stays the ToR (the contracts' one ranking of kinds). */
export const moreSpecific = moreSpecificKind;

/** A URL as a registration, or null when it is not an absolute URL. */
export function registration(
  rawUrl: string,
  kind: DocumentKind,
  context: string | null,
): LinkRegistration | null {
  const url = normaliseUrl(rawUrl);
  const urlHash = urlKey(rawUrl);
  if (url === null || urlHash === null) {
    return null;
  }
  return { url, urlHash, kind, context: context?.slice(0, 500) ?? null };
}

/** A site's home page: a web page the tender cites, never a document to fetch. */
function isSiteRoot(url: string): boolean {
  const parsed = URL.parse(url);
  return parsed !== null && parsed.pathname === '/' && parsed.search === '';
}

/**
 * The document links in a notice body (L-17), one per URL with its most
 * specific kind. The body is flattened with link targets kept: the legacy
 * flattener dropped them, so a ToR linked as words was invisible here. A
 * site's home page is kept as a reference link, recorded and never fetched.
 */
export function noticeLinks(bodyHtml: string): LinkRegistration[] {
  const text = htmlToText(bodyHtml, { keepLinkTargets: true });
  const byHash = new Map<string, LinkRegistration>();
  for (const link of extractNoticeLinks(text)) {
    const kind = isSiteRoot(link.url) ? 'reference_link' : link.kind;
    const found = registration(link.url, kind, link.context);
    if (found === null) {
      continue;
    }
    const known = byHash.get(found.urlHash);
    byHash.set(
      found.urlHash,
      known === undefined
        ? found
        : {
            ...known,
            kind: moreSpecific(known.kind, found.kind),
            context: known.context ?? found.context,
          },
    );
  }
  return [...byHash.values()];
}

/** A due document and the delay that keeps its host's requests apart. */
export interface ScheduledFetch {
  readonly documentId: string;
  readonly delayMs: number;
}

/**
 * Spreads a batch of fetches so no host is asked twice within the politeness
 * delay (legacy HARVEST_PER_HOST_DELAY, 1.5 s): these hosts are somebody's
 * file server, not an API with a quota. The delay is applied when the job is
 * queued, so the spacing holds across every worker replica, not just one.
 */
export function scheduleFetches(
  documents: readonly { readonly id: string; readonly url: string }[],
  delayMs?: number,
): ScheduledFetch[] {
  // A clock frozen at zero turns each reservation into the offset of its slot.
  const throttle = new HostThrottle({
    now: () => 0,
    ...(delayMs === undefined ? {} : { delayMs }),
  });
  return documents.map((document) => {
    const host = hostKey(document.url);
    return { documentId: document.id, delayMs: host === null ? 0 : throttle.reserve(host) };
  });
}
