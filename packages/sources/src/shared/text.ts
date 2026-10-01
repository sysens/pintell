import type { JsonValue } from '@pintell/contracts';

import type { CountryContext } from '../types.js';

/**
 * Column widths of the notice table, carried over from the legacy schema so a
 * mapped value always fits where the worker stores it. Truncation happens here,
 * once, instead of as a database error on one row of a batch.
 */
export const NOTICE_FIELD_LIMITS = {
  id: 64,
  noticeType: 255,
  noticeStatus: 64,
  language: 64,
  deadlineTime: 32,
  country: 255,
  projectId: 64,
  bidReference: 255,
  procurementGroup: 32,
  procurementMethodCode: 32,
  procurementMethodName: 255,
  contactName: 255,
  contactOrganization: 512,
  contactEmail: 320,
  contactPhone: 128,
  contactCountry: 255,
  contactWebUrl: 512,
} as const;

/** Upstream placeholders that mean "no value" and must never be shown as one. */
const NULL_WORDS = new Set(['none', 'null', 'n/a']);

/**
 * A JSON value as display text: trimmed, lists joined with spaces, the
 * upstream null-words blanked, and cut to `maxLength` code points.
 *
 * Fails soft by design. Upstream records are irregular (about a quarter of World
 * Bank notices carry the contact block, the rest do not), so a missing or odd
 * value becomes `''` rather than an exception.
 */
export function cleanText(value: JsonValue | undefined, maxLength?: number): string {
  const text = scalarText(value).trim();
  if (NULL_WORDS.has(text.toLowerCase())) {
    return '';
  }
  return maxLength === undefined ? text : truncate(text, maxLength);
}

function scalarText(value: JsonValue | undefined): string {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  // Lists and nested records (the documents API wraps some titles as
  // `[{"docna": "…"}]`) contribute their leaf text, never their JSON syntax.
  const items = Array.isArray(value) ? value : Object.values(value);
  return items
    .map(scalarText)
    .filter((text) => text.trim() !== '')
    .join(' ');
}

/** Cuts to `maxLength` code points, never splitting a surrogate pair. */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  return Array.from(text).slice(0, maxLength).join('');
}

/**
 * Text that stops mid-thought — cut by a source's fixed-width column, or by
 * our own cap — ended at its last whole word with an ellipsis, so no word is
 * shown half. `wholeLastWord` says the text already ends on a word boundary.
 */
export function endAtWord(text: string, wholeLastWord = false): string {
  const body = wholeLastWord ? text : text.replace(/\s+\S*$/u, '');
  return `${body.replace(/[\s,;:.–—-]+$/u, '')}…`;
}

/** At most `maxLength` code points; longer text ends at a whole word with an ellipsis. */
export function clipAtWord(text: string, maxLength: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxLength) {
    return text;
  }
  const head = chars.slice(0, maxLength - 1).join('');
  return endAtWord(head, /\s/u.test(chars[maxLength - 1] ?? ''));
}

/** Collapses every whitespace run to one space and trims the ends. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

/** The first argument that is not blank after trimming, else `''`. */
export function firstNonBlank(...values: readonly (string | null | undefined)[]): string {
  for (const value of values) {
    const trimmed = value?.trim() ?? '';
    if (trimmed !== '') {
      return trimmed;
    }
  }
  return '';
}

/** A non-negative integer count as upstream sends it (`"413000"` or `413000`), else null. */
export function parseCount(value: string | number | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  const text = value?.trim() ?? '';
  return /^\d+$/u.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : null;
}

/** Escapes a string for literal use inside a `RegExp`. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/** Escapes text for inclusion in HTML element content or a quoted attribute. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

/**
 * Renders labelled plain-text lines as HTML paragraphs, so a body composed from
 * fields displays line by line instead of collapsing into one run of text.
 */
export function linesToHtml(text: string): string {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('\n');
}

/** Identity spelling, whitespace-normalised: what a country name is without the domain's alias table. */
export function normaliseCountryName(name: string): string {
  return collapseWhitespace(name);
}

/** Country handling for callers that have no focus group and no alias table. */
export const PLAIN_COUNTRY_CONTEXT: CountryContext = {
  canonicalCountry: normaliseCountryName,
  focusCountries: new Set<string>(),
};
