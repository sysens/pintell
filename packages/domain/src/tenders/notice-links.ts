import type { NoticeLinkKind, TermsSummary, TorState } from '@pintell/contracts';

import { decodeEntities, tidy } from './text.js';

/**
 * The documents a bidder needs, found in the notice body.
 *
 * The Terms of Reference describes the work, and it is in neither upstream API:
 * borrowers paste the link into the notice text in remarkably consistent words
 * ("The detailed Terms of Reference (TOR) for the assignment can be found at the
 * following link: https://docs.google.com/…"). The URL itself is usually an
 * opaque drive id, so a link is classified by the words just before it.
 *
 * Callers pass the body as text; `htmlToText(html, { keepLinkTargets: true })`
 * keeps each anchor's URL beside its words, so a TOR linked as text is found.
 */

export type { NoticeLinkKind, TorState };

export interface NoticeLink {
  readonly url: string;
  readonly kind: NoticeLinkKind;
  /**
   * The link text: the borrower's own words that introduced the link (up to
   * 160 characters, the anchor text included when the body kept its targets),
   * shown as the link's label. Null when the URL opens the text.
   */
  readonly context: string | null;
}

/** How the TOR can be obtained, most useful first (`TorState` names the four). */
export type TorAvailability =
  | {
      readonly state: 'link';
      readonly links: readonly NoticeLink[];
      /** An address to request it from as well, when the notice gives one. */
      readonly email: string | null;
    }
  | { readonly state: 'email'; readonly email: string }
  | { readonly state: 'mention' }
  | { readonly state: 'none' };

/**
 * A closing round bracket is allowed through and judged in `cleanUrl`: it ends
 * the sentence in "(see https://x.io/a)" but belongs to the path in ".../a_(final)".
 */
const URL_RE = /https?:\/\/[^\s<>"'\]}]+/gi;

/**
 * The domain part is deliberately greedy (subdomains are common), so the
 * sentence's full stop is caught with it and trimmed in `cleanEmail`.
 */
export const EMAIL_RE = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+\.[\p{L}\p{N}_.-]{2,}/gu;

/**
 * TOR wording in the four languages of the corpus. The legacy pattern also
 * accepted "to r" with a space, which only ever added addressee lines such as
 * "To R. Karimov"; `ToR`, `TOR` and `TORs` are all whole words.
 */
export const TOR_RE =
  /terms?\s+of\s+reference|termes?\s+de\s+r[eé]f[eé]rence|t[eé]rminos\s+de\s+referencia|termos\s+de\s+refer[eê]ncia|\btors?\b|\btdrs?\b/i;

/** The legacy French pattern expected "dossier d appel" and never met the apostrophe. */
const BIDDING_RE =
  /bidding\s+documents?|tender\s+documents?|registration\s+form|request\s+for\s+proposals?|dossier\s+d['’\s]*appel|pliegos?\b|documentos?\s+de\s+licita/i;

/** Long enough for the describing sentence, short enough not to reach the previous paragraph. */
const LINK_CONTEXT_CHARS = 180;
const TOR_EMAIL_CONTEXT_CHARS = 220;
const LINK_TEXT_CHARS = 160;

const TRAILING = /[.,;:!? ]+$/;
const KIND_ORDER: Readonly<Record<NoticeLinkKind, number>> = { tor: 0, bidding: 1, other: 2 };

/** Drops the sentence punctuation glued to the end of a URL. */
function cleanUrl(raw: string): string {
  let url = raw.replace(TRAILING, '');
  const count = (text: string, char: string): number => text.split(char).length - 1;
  // A closing bracket belongs to the path only when the URL opened one, and
  // punctuation can hide behind an unmatched one, so strip in turns.
  while (url.endsWith(')') && count(url, ')') > count(url, '(')) {
    url = url.slice(0, -1).replace(TRAILING, '');
  }
  return url;
}

/** The start of an absolute URL, wherever it sits in the text. */
const SCHEME_RE = /https?:\/\//giu;
/** A path opening with a scheme-less host name: the link's visible text run onto its target. */
const GLUED_HOST_RE = /^\/www\.[^/]*/iu;

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./u, '');
}

/**
 * Undoes what a PDF-to-text pass does to a hyperlink: its target and its
 * visible text run together, as in `https://a.org/https://a.org/www.a`. A URL
 * that starts again on its own host inside its own path keeps its last copy
 * (only on the same host: a web archive's `/web/2020/https://b.org/…` is a
 * real address, and a query may carry a URL by design), and a scheme-less host
 * name opening the path is cut off with whatever follows it.
 */
function repairRunOn(url: string): string {
  const outer = URL.parse(url);
  if (outer === null) {
    return url;
  }
  const queryAt = url.indexOf('?');
  const pathEnd = queryAt < 0 ? url.length : queryAt;
  const copies = [...url.matchAll(SCHEME_RE)].filter(
    (copy) => copy.index > 0 && copy.index < pathEnd,
  );
  for (const copy of copies.reverse()) {
    const inner = URL.parse(url.slice(copy.index));
    if (inner !== null && bareHost(inner.hostname) === bareHost(outer.hostname)) {
      return repairRunOn(url.slice(copy.index));
    }
  }
  return GLUED_HOST_RE.test(outer.pathname) ? `${outer.origin}/` : url;
}

function isUsable(url: string): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const parsed = new URL(url);
  return (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname.includes('.')
  );
}

/** Trims the punctuation the greedy domain match swallowed; null when nothing usable is left. */
export function cleanEmail(raw: string): string | null {
  const address = raw.replace(/[.-]+$/, '');
  // RFC 5321 caps a deliverable address at 254 characters; longer is a parse run-on.
  if (address.length > 254) {
    return null;
  }
  const at = address.lastIndexOf('@');
  if (at <= 0) {
    return null;
  }
  return address.slice(at + 1).includes('.') ? address : null;
}

function classify(context: string): NoticeLinkKind {
  if (TOR_RE.test(context)) {
    return 'tor';
  }
  return BIDDING_RE.test(context) ? 'bidding' : 'other';
}

/**
 * Every usable http(s) link in the notice body, labelled by what precedes it,
 * TOR first, then bidding documents, then the rest — the order a bidder opens
 * them. A URL seen twice keeps its most specific reading.
 */
export function extractNoticeLinks(text: string | null | undefined): NoticeLink[] {
  if (!text) {
    return [];
  }
  const decoded = decodeEntities(text);
  const best = new Map<string, NoticeLink>();
  for (const match of decoded.matchAll(URL_RE)) {
    const url = repairRunOn(cleanUrl(match[0]));
    if (!isUsable(url)) {
      continue;
    }
    const context = tidy(decoded.slice(Math.max(0, match.index - LINK_CONTEXT_CHARS), match.index));
    const link: NoticeLink = {
      url,
      kind: classify(context),
      context: context === '' ? null : context.slice(-LINK_TEXT_CHARS),
    };
    const previous = best.get(url);
    if (previous === undefined || KIND_ORDER[link.kind] < KIND_ORDER[previous.kind]) {
      best.set(url, link);
    }
  }
  return [...best.values()].sort((left, right) => KIND_ORDER[left.kind] - KIND_ORDER[right.kind]);
}

/**
 * The address to request the TOR from when no link was published. Only an
 * address introduced by TOR wording counts: a notice lists several e-mails, and
 * returning the submission address sends the request nowhere.
 */
export function findTorEmail(text: string | null | undefined): string | null {
  if (!text) {
    return null;
  }
  const decoded = decodeEntities(text);
  for (const match of decoded.matchAll(EMAIL_RE)) {
    const context = decoded.slice(Math.max(0, match.index - TOR_EMAIL_CONTEXT_CHARS), match.index);
    if (TOR_RE.test(context)) {
      const address = cleanEmail(match[0]);
      if (address !== null) {
        return address;
      }
    }
  }
  return null;
}

/**
 * Whether the bank's own form carries the TOR (ADB's "Terms of Reference" tab,
 * for one): its objective, scope or outputs are stated, not only keywords. A
 * TOR held this way is as much read as a fetched file.
 */
export function formHoldsTor(terms: TermsSummary | null): boolean {
  return (
    terms !== null &&
    [terms.objective, terms.scope, terms.outputs].some(
      (text) => text !== null && text.trim() !== '',
    )
  );
}

/** Whether the notice refers to a TOR at all, linked or not. */
export function mentionsTor(text: string | null | undefined): boolean {
  return Boolean(text) && TOR_RE.test(decodeEntities(text ?? ''));
}

/**
 * How a bidder gets the TOR: a link, an address to ask, only a mention ("will
 * be shared with shortlisted firms" — saying so beats an empty panel), or none.
 */
export function torAvailability(text: string | null | undefined): TorAvailability {
  const links = extractNoticeLinks(text).filter((candidate) => candidate.kind === 'tor');
  const email = findTorEmail(text);
  if (links.length > 0) {
    return { state: 'link', links, email };
  }
  if (email !== null) {
    return { state: 'email', email };
  }
  return mentionsTor(text) ? { state: 'mention' } : { state: 'none' };
}
