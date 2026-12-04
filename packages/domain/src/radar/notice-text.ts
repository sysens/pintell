import { window } from './deadline-text.js';

/**
 * Facts read from a notice's own text: e-mail addresses, reference numbers,
 * amendment markers. Every value carries the verbatim stretch it came from.
 */

/** Free webmail domains: an official procurement contact should not need one. */
const WEBMAIL =
  /@(?:gmail|googlemail|yahoo|hotmail|outlook|live|aol|icloud|proton(?:mail)?|mail\.ru|bk\.ru|list\.ru|inbox\.(?:ru|uz)|yandex\.(?:ru|com|uz|kz|by)|ya\.ru|rambler\.ru|umail\.uz|mail\.kz|mail\.tj|ukr\.net|i\.ua)(?:\.[a-z]{2,3})*$/i;

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

export function isWebmail(email: string): boolean {
  return WEBMAIL.test(email.trim());
}

export interface Located {
  readonly value: string;
  /** Verbatim text around the value; the value is an exact substring of it. */
  readonly quote: string;
}

/** Distinct e-mail addresses in reading order, each with its sentence. */
export function emailsIn(text: string): Located[] {
  const flat = text.replace(/\s+/g, ' ');
  const seen = new Set<string>();
  const found: Located[] = [];
  for (const match of flat.matchAll(EMAIL)) {
    const value = match[0].replace(/\.+$/, '');
    const key = value.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    found.push({ value, quote: window(flat, match.index - 110, match.index + value.length + 40) });
  }
  return found;
}

/** Reference numbers as printed: capitals, digits and separators, at least three parts. */
const REFERENCE = /\b[A-Z]{2,}[A-Z0-9]*(?:[-/.][A-Z0-9]+){2,9}\b/g;

/** Letters and digits only, upper case: "KSP-CQS-02/2" and "KSP/CQS/02-2" compare equal. */
export function referenceKey(reference: string | null | undefined): string {
  return memo(referenceKeys, reference ?? '', (value) =>
    value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
  );
}

/** Every notice of a project is matched against every award's reference: each key is worked out once. */
const referenceKeys = new Map<string, string>();

/** shortcut: cleared when full, not least-recently-used; enough while a sweep reads one project at a time. */
export function memo(
  map: Map<string, string>,
  key: string,
  compute: (key: string) => string,
): string {
  let value = map.get(key);
  if (value === undefined) {
    if (map.size >= 50_000) {
      map.clear();
    }
    value = compute(key);
    map.set(key, value);
  }
  return value;
}

export function referencesIn(text: string): Located[] {
  const flat = text.replace(/\s+/g, ' ');
  const seen = new Set<string>();
  const found: Located[] = [];
  for (const match of flat.matchAll(REFERENCE)) {
    const key = referenceKey(match[0]);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    found.push({
      value: match[0],
      quote: window(flat, match.index - 80, match.index + match[0].length + 40),
    });
  }
  return found;
}

/**
 * Words that open an amendment, an extension or an addendum, each with how far
 * into the text it may sit to count. The World Bank republishes an amended
 * notice under the same id with the amendment on top and moves the notice
 * date to the amendment's (verified on live notices, December 2026), so only
 * the opening is read: "Amendment (Update) of the Feasibility Study" further
 * down is an assignment title, not a marker.
 */
const OPENING = 1600;
const AMENDMENT_MARKERS: readonly (readonly [RegExp, number])[] = [
  [/\b(?:amendment|addendum|corrigendum)\s*(?:no\.?|n[°º]|#|-)?\s*\d/iu, 700],
  // A bare word counts only at the very top: further down it is likely a title.
  [/\b(?:amendment|addendum|corrigendum)\b(?!\s*\()/iu, 150],
  // Unambiguous phrases count after a long header too (OP00477739: about 1,000 characters in).
  [/\bextension of (?:the )?(?:submission |eoi |bid )?(?:deadline|date|request)/iu, OPENING],
  [/\bdeadline[^.]{0,80}\bextended\b/iu, OPENING],
  [/\bextended (?:submission )?deadline\b/iu, OPENING],
  [/\boriginal (?:eoi |bid )?submission deadline\b/iu, OPENING],
  [/\bin reference to the (?:EoI|REoI|notice|invitation|request)\b/iu, OPENING],
  [/\b(?:rectificatif|modificatif|additif|prorogation|report de la date)\b/iu, OPENING],
  [/\b(?:enmienda|adenda)\b|pr[oó]rroga/iu, OPENING],
  // "изменение климата" is climate change: only a numbered change or an extended term counts.
  [
    /(?:изменени[еяй]|дополнени[еяй]|поправк[аи])\s*(?:№|n|no)\s*\d|продлени[еяй]\s+срока/iu,
    OPENING,
  ],
];

export interface AmendmentMarker {
  /** The marker as printed. */
  readonly marker: string;
  readonly quote: string;
}

export function amendmentMarker(text: string): AmendmentMarker | null {
  const opening = text.replace(/\s+/g, ' ').slice(0, OPENING);
  for (const [pattern, reach] of AMENDMENT_MARKERS) {
    const match = pattern.exec(opening);
    if (match !== null && match.index <= reach) {
      return {
        marker: match[0],
        quote: window(opening, match.index - 60, match.index + match[0].length + 160),
      };
    }
  }
  return null;
}

/**
 * The publication date an amended notice restates ("in reference to the EoI
 * dated November 20, 2026"), when it does: the notice date upstream now holds
 * the amendment's.
 */
const ORIGINAL_DATE =
  /(?:EoI|REoI|notice|invitation|request|announcement)\s+(?:dated|published on|of)\s+((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d\d|\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December),?\s+20\d\d)/iu;

export function restatedPublication(text: string): Located | null {
  const flat = text.replace(/\s+/g, ' ');
  const match = ORIGINAL_DATE.exec(flat);
  return match?.[1] === undefined
    ? null
    : {
        value: match[1],
        quote: window(flat, match.index - 40, match.index + match[0].length + 40),
      };
}
