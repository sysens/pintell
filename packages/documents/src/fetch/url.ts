import { sha256Hex } from '../internal/hash.js';

/**
 * Canonical form of a URL, so one document is not registered (or fetched) twice.
 *
 * Only what cannot change the response is folded: the WHATWG serialisation
 * lower-cases the scheme and host (and punycodes it), drops a default port, and
 * the fragment is removed. The query string is kept exactly as written — on a
 * Drive link the id lives there, and on a borrower's CMS `?download=1` is the
 * difference between the file and a landing page.
 *
 * Returns `null` for text that is not an absolute URL.
 */
export function normaliseUrl(raw: string): string | null {
  const parsed = URL.parse(raw.trim());
  if (parsed === null) {
    return null;
  }
  parsed.hash = '';
  return parsed.href;
}

/** SHA-256 of the normalised URL: URLs routinely exceed any sane index key length. */
export function urlKey(raw: string): string | null {
  const normalised = normaliseUrl(raw);
  return normalised === null ? null : sha256Hex(normalised);
}

/** The host a politeness delay is keyed on, or `null` for an unparseable URL. */
export function hostKey(raw: string): string | null {
  const parsed = URL.parse(raw.trim());
  return parsed === null || parsed.hostname === '' ? null : parsed.hostname;
}

const DRIVE_FILE_PATH = /^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/;
const DOCS_PATH = /^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{10,})/;
const DOCS_EXPORT_FORMAT: Readonly<Record<string, string>> = {
  document: 'pdf',
  spreadsheets: 'xlsx',
  presentation: 'pdf',
};

function isGoogleHost(hostname: string): boolean {
  return hostname === 'google.com' || hostname.endsWith('.google.com');
}

function driveDownload(id: string, resourceKey: string | null): string {
  const target = new URL('https://drive.google.com/uc');
  target.searchParams.set('export', 'download');
  target.searchParams.set('id', id);
  // Files shared before Google's 2021 security update only open with their
  // resource key; dropping it turns a public file into an access wall.
  if (resourceKey !== null) {
    target.searchParams.set('resourcekey', resourceKey);
  }
  return target.href;
}

/**
 * Rewrites a Google share link into the URL that actually serves bytes.
 *
 * Google hosts most of the ToR corpus and none of its share links return a
 * file: `/file/d/<id>/view` is a viewer page and `/document/d/<id>/edit` is an
 * editor. Fetching either stores an HTML shell and reports the document as
 * unreadable — a wrong answer rather than a missing one.
 *
 * Matching is on the parsed host and path, not on the raw string (the legacy
 * regex also rewrote any URL that merely mentioned a Drive path in its query,
 * and accepted hosts such as `evilgoogle.com` for the `open?id=` form).
 * Anything not recognised is returned unchanged.
 */
export function toDirectUrl(raw: string): string {
  const parsed = URL.parse(raw.trim());
  if (parsed === null) {
    return raw;
  }
  const resourceKey = parsed.searchParams.get('resourcekey');

  if (parsed.hostname === 'drive.google.com') {
    const file = DRIVE_FILE_PATH.exec(parsed.pathname);
    if (file?.[1] !== undefined) {
      return driveDownload(file[1], resourceKey);
    }
  }

  if (parsed.hostname === 'docs.google.com') {
    const doc = DOCS_PATH.exec(parsed.pathname);
    const kind = doc?.[1];
    const id = doc?.[2];
    if (kind !== undefined && id !== undefined) {
      const format = DOCS_EXPORT_FORMAT[kind] ?? 'pdf';
      return `https://docs.google.com/${kind}/d/${id}/export?format=${format}`;
    }
  }

  // `open?id=` is the older share form for both products.
  if (isGoogleHost(parsed.hostname) && parsed.pathname === '/open') {
    const id = parsed.searchParams.get('id');
    if (id !== null && /^[\w-]{10,}$/.test(id)) {
      return driveDownload(id, resourceKey);
    }
  }

  return raw;
}
