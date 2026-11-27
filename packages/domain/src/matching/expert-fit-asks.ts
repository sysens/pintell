import type { Degree } from '@pintell/contracts';

import { distinctWords, GENERIC_TITLE_WORDS } from './expert-fit-titles.js';
import { rule } from './expert-seat-rule.js';

/**
 * What the requirements of a position ask, read from the document's own
 * words: the least degree accepted and the disciplines it may be in, the
 * languages demanded and the ones welcomed, the countries experience is
 * asked in.
 */

const DEGREE_MARKS: readonly (readonly [Degree, RegExp])[] = [
  ['phd', /\bph\.?\s?d\b|doctora|кандидат\p{L}*\s+наук|доктор\p{L}*\s+наук/iu],
  ['master', /master|\bm\.?\s?sc\b|\bmba\b|postgraduate|advanced\s+degree|магистр/iu],
  [
    'bachelor',
    /bachelor|\bb\.?\s?sc\b|\bb\.?\s?eng\b|\bbs\b|\bbe\b|university\s+degree|degree\s+in|graduate|высш\p{L}+\s+(?:техническ\p{L}+\s+)?образовани|диплом/iu,
  ],
];

/**
 * The lowest degree a requirement accepts: the level it names first. "A
 * degree in civil engineering, preferably a Master's" asks for a degree;
 * "MSc or PhD" asks for a Master's.
 */
export function requiredDegree(text: string | null): Degree | null {
  if (text === null) {
    return null;
  }
  let first: { readonly degree: Degree; readonly at: number } | null = null;
  for (const [degree, pattern] of DEGREE_MARKS) {
    const at = text.search(pattern);
    if (at >= 0 && (first === null || at < first.at)) {
      first = { degree, at };
    }
  }
  return first?.degree ?? null;
}

/**
 * Words of an education requirement that name no discipline: the degree and
 * its level, the wording around them, and the words half of all fields share
 * ("engineering", "science", "management"). A profile's field of study is
 * often the degree's name ("Master of Science - MS"), which must not answer
 * "a Master's degree in …".
 */
export const NOT_A_FIELD: ReadonlySet<string> = new Set([
  ...GENERIC_TITLE_WORDS,
  ...(
    'degree degrees university college institute institution school high higher education ' +
    'bachelor bachelors master masters doctor doctorate philosophy phd msc bsc ms bs ba ma be ' +
    'meng beng diploma certificate graduate postgraduate post engineering science sciences arts ' +
    'studies management project technology technical general advanced professional program ' +
    'programme course level equivalent relevant related similar closely respective field fields ' +
    'discipline disciplines subject subjects area areas other any such with from at is as an ' +
    'will must shall should have hold minimum least preferably preferred required desirable ' +
    'advantage recognized accredited qualification qualifications training experience year years ' +
    'высшее образование техническое диплом степень бакалавр магистр специальность специальности ' +
    'или в'
  ).split(' '),
]);

/** The disciplines an education requirement names, as stemmed words ("civil", "geolog"). */
export function requiredFields(text: string | null): string[] {
  return text === null ? [] : distinctWords(text, NOT_A_FIELD);
}

const LANGUAGES: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['english', rule(String.raw`\benglish\b|английск\w*`)],
  ['russian', rule(String.raw`\brussian\b|русск\w*`)],
  ['arabic', rule(String.raw`\barabic\b|арабск\w*`)],
  ['french', rule(String.raw`\bfrench\b|французск\w*`)],
  ['spanish', rule(String.raw`\bspanish\b|испанск\w*`)],
  ['german', rule(String.raw`\bgerman\b|немецк\w*`)],
  ['portuguese', rule(String.raw`\bportuguese\b`)],
  ['turkish', rule(String.raw`\bturkish\b|турецк\w*`)],
  ['chinese', rule(String.raw`\bchinese\b|китайск\w*`)],
  ['tajik', rule(String.raw`\btajik\b|таджикск\w*`)],
  ['uzbek', rule(String.raw`\buzbek\b|узбекск\w*`)],
  ['kazakh', rule(String.raw`\bkazakh\b|казахск\w*`)],
  ['kyrgyz', rule(String.raw`\bkyrgyz\b|кыргызск\w*|киргизск\w*`)],
  ['turkmen', rule(String.raw`\bturkmen\b|туркменск\w*`)],
  ['romanian', rule(String.raw`\bromanian\b|румынск\w*`)],
];

/** A clause that names a language or a region as welcome rather than required. */
const OPTIONAL = /advantage|prefer|desir|asset|\bplus\b|beneficial|желательн|преимуществ/iu;

/** A requirement's clauses, the demanding ones apart from the welcoming ones. */
export function clauses(text: string | null): {
  readonly required: string;
  readonly welcomed: string;
} {
  const all = text === null ? [] : text.split(/[;.\n]+/u);
  return {
    required: all.filter((clause) => !OPTIONAL.test(clause)).join(' ; '),
    welcomed: all.filter((clause) => OPTIONAL.test(clause)).join(' ; '),
  };
}

const languagesIn = (text: string): string[] =>
  LANGUAGES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

/** The languages a requirement makes mandatory, lower-case English names. */
export function requiredLanguages(text: string | null): string[] {
  return languagesIn(clauses(text).required);
}

/** The languages a requirement welcomes without demanding them. */
export function welcomedLanguages(text: string | null): string[] {
  const required = new Set(requiredLanguages(text));
  return languagesIn(clauses(text).welcomed).filter((language) => !required.has(language));
}

const COUNTRIES: readonly (readonly [name: string, pattern: RegExp])[] = [
  ['Uzbekistan', rule(String.raw`\buzbekistan\b|узбекистан\w*`)],
  ['Kazakhstan', rule(String.raw`\bkazakhstan\b|казахстан\w*`)],
  ['Kyrgyzstan', rule(String.raw`\bkyrgyzstan\b|kyrgyz\s+republic|кыргызстан\w*|киргизи\w+`)],
  ['Tajikistan', rule(String.raw`\btajikistan\b|таджикистан\w*`)],
  ['Turkmenistan', rule(String.raw`\bturkmenistan\b|туркменистан\w*|туркмени\w+`)],
  ['Azerbaijan', rule(String.raw`\bazerbaijan\b|азербайджан\w*`)],
  ['Armenia', rule(String.raw`\barmenia\b|армени\w+`)],
  ['Georgia', rule(String.raw`\bgeorgia\b|грузи\w+`)],
  ['Moldova', rule(String.raw`\bmoldova\b|молдов\w+|молдави\w+`)],
  ['Ukraine', rule(String.raw`\bukraine\b|украин\w+`)],
  ['Belarus', rule(String.raw`\bbelarus\b|беларус\w*|белорусси\w+`)],
  [
    'Russia',
    rule(String.raw`\brussia\b|russian\s+federation|\bроссия\b|российск\w+\s+федераци\w+`),
  ],
  ['Mongolia', rule(String.raw`\bmongolia\b|монголи\w+`)],
  ['Afghanistan', rule(String.raw`\bafghanistan\b|афганистан\w*`)],
];

const CENTRAL_ASIA = ['Uzbekistan', 'Kazakhstan', 'Kyrgyzstan', 'Tajikistan', 'Turkmenistan'];
const CAUCASUS = ['Azerbaijan', 'Armenia', 'Georgia'];

/** The names requirements give a group of countries, and the countries meant. */
const COUNTRY_GROUPS: readonly (readonly [pattern: RegExp, names: readonly string[]])[] = [
  [
    rule(String.raw`\bcis\b|commonwealth\s+of\s+independent\s+states|\bснг\b`),
    [...CENTRAL_ASIA, ...CAUCASUS, 'Moldova', 'Ukraine', 'Belarus', 'Russia'],
  ],
  [rule(String.raw`central\s+asia\w*|центральн\w+\s+ази\w+|средн\w+\s+ази\w+`), CENTRAL_ASIA],
  [rule(String.raw`\bcaucasus\b|кавказ\w*`), CAUCASUS],
];

/** The countries a text asks experience in, by name or as a group ("CIS countries"). */
export function countriesIn(text: string): string[] {
  const named = COUNTRIES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  const grouped = COUNTRY_GROUPS.flatMap(([pattern, names]) => (pattern.test(text) ? names : []));
  return [...new Set([...named, ...grouped])];
}

const countryPattern = new Map(COUNTRIES);

/** Whether a place a profile names ("Kazakhstan", "Almaty, Kazakhstan") is in one of `countries`. */
export function isIn(place: string, countries: readonly string[]): boolean {
  return countries.some((country) => countryPattern.get(country)?.test(place) === true);
}
