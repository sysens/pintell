import { type HtmlDocument, attr, parseHtml, textOf } from '../html/dom.js';
import { collapseWhitespace } from '../shared/text.js';

/**
 * The World Bank's own author page for a staff member:
 * `https://blogs.worldbank.org/en/team/{first initial}/{first-last}`.
 *
 * Why this source and nothing wider: it is published by the employer, about
 * the employee, in their professional capacity — the Bank chose to put this
 * title, biography and portrait online under its own name. Personal accounts on
 * social platforms are a different thing (not employer-published, and
 * collecting them per person is dossier-building), so this reads one
 * first-party page and stops. Only the portrait's URL is kept, never a copy:
 * the image stays the Bank's to change or withdraw.
 */

/** The portrait is the one image on the Bank's collaboration CDN; everything else is chrome. */
const PORTRAIT_PREFIX = 'https://s7d1.scene7.com/is/image/wbcollab/picture-';

/** The biography starts after the language switcher, the last piece of furniture above it. */
const BIO_START = 'This page in:';

/**
 * Where the biography ends: the author's post list, then the site footer.
 * Observed live — without the footer markers a bio ended "…University of
 * Mumbai, India. More Posts By Mohini Legal Privacy Notice Access to …".
 */
const BIO_END = [
  'More Posts By',
  'Blogs by',
  'Recent Blogs',
  'Latest Blogs',
  'Legal Privacy Notice',
  'Privacy Notice',
  'Access to Information',
  'All Rights Reserved',
  'Skip to',
] as const;

/** A biography is prose; anything shorter is a stray caption. */
const MIN_BIO_LENGTH = 80;

export interface StaffPageContent {
  /** The job title the Bank gives them ("Senior Health Specialist"); blank when absent. */
  readonly title: string;
  readonly bio: string;
  readonly photoUrl: string;
}

/**
 * The author URL for a name, or null when one cannot be formed.
 *
 * The path keys on the *first* name's initial — Koji Nishida lives under `/k/`
 * and `/n/koji-nishida` is a 404 — and uses the first and last words only.
 * Accents are folded ("Solène" → "solene"); the legacy code dropped accented
 * letters outright and produced a slug the Bank does not use.
 */
export function staffPageUrl(name: string, baseUrl: string): string | null {
  const words = name
    .trim()
    .split(/[\s,]+/u)
    .filter((part) => part.replace(/\./gu, '') !== '')
    .map((part) =>
      part
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z]/gu, ''),
    )
    .filter((word) => word.length > 1);
  const first = words[0];
  const last = words.at(-1);
  if (words.length < 2 || first === undefined || last === undefined) {
    return null;
  }
  return `${baseUrl.replace(/\/+$/u, '')}/${first.charAt(0)}/${first}-${last}`;
}

/** Reads title, biography and portrait off an author page. */
export function parseStaffPage(html: string, name: string): StaffPageContent {
  const page = parseHtml(html);
  return { title: jobTitle(page), bio: biography(page, name), photoUrl: portrait(page) };
}

/** "Mohini Kak | Senior Health Specialist" → the half after the bar. */
function jobTitle(page: HtmlDocument): string {
  const raw = collapseWhitespace(page.$('title').first().text());
  const bar = raw.indexOf('|');
  return bar === -1 ? '' : raw.slice(bar + 1).trim();
}

function portrait(page: HtmlDocument): string {
  const { $ } = page;
  for (const image of $('img[src]').toArray()) {
    const src = attr($, image, 'src') ?? '';
    if (src.startsWith(PORTRAIT_PREFIX)) {
      return src;
    }
  }
  return '';
}

/**
 * The biography, cut out of the page's flattened text by what surrounds it
 * rather than by a class name: the markup changes, the language switcher above
 * the bio does not. After the switcher's language list, the bio opens with the
 * person's name; it is cut at the earliest furniture marker past the minimum
 * length, so a later marker cannot re-extend past an earlier cut.
 */
function biography(page: HtmlDocument, name: string): string {
  const text = textOf(page.$.root()[0]);
  const start = text.indexOf(BIO_START);
  if (start === -1) {
    return '';
  }
  const after = text.slice(start + BIO_START.length);
  const anchor = after.indexOf(collapseWhitespace(name));
  if (anchor === -1) {
    return '';
  }
  let bio = after.slice(anchor).trim();
  const cuts = BIO_END.map((marker) => bio.indexOf(marker)).filter((cut) => cut > MIN_BIO_LENGTH);
  if (cuts.length > 0) {
    bio = bio.slice(0, Math.min(...cuts)).trim();
  }
  return bio.length >= MIN_BIO_LENGTH ? bio : '';
}
