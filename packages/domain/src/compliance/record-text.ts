import { isVocabularyCode, type ProfileVocabularyName } from '@pintell/contracts';

import { countryCode } from './gates/countries.js';
import { matchText, type TextMatch } from './text-match.js';

/**
 * Record fields holding the bidder's own wording (a contract's description and
 * client, an assignment's title and role, a sector, a degree and its field).
 * A notice's phrase is rarely written there word for word ("Bachelor's degree"
 * against "BSc in Finance"), so a mismatch says nothing: it is left open for
 * the bidder to answer, never failed — a failed verdict on a mandatory
 * criterion blocks the tender.
 */
const NARRATIVE_FIELDS: ReadonlySet<string> = new Set([
  'description',
  'title',
  'role',
  'client',
  'sector',
  'degree',
  'field',
]);

const CENTRAL_ASIA = [
  'Kazakhstan',
  'Kyrgyz Republic',
  'Kyrgyzstan',
  'Tajikistan',
  'Turkmenistan',
  'Uzbekistan',
];
const SOUTH_CAUCASUS = ['Armenia', 'Azerbaijan', 'Georgia'];
const CIS = [
  ...CENTRAL_ASIA,
  'Armenia',
  'Azerbaijan',
  'Belarus',
  'Moldova',
  'Russia',
  'Russian Federation',
];
const FORMER_SOVIET_UNION = [...CIS, 'Georgia', 'Ukraine', 'Estonia', 'Latvia', 'Lithuania'];

/**
 * Regions a notice names where a country is expected ("experience in Central
 * Asia"), as the countries they cover. Keys are written as `regionKey` folds
 * them. A country record matches a region when it names one of its members.
 */
const COUNTRY_REGIONS: ReadonlyMap<string, readonly string[]> = new Map([
  ['central asia', CENTRAL_ASIA],
  ['cis', CIS],
  ['commonwealth of independent states', CIS],
  ['south caucasus', SOUTH_CAUCASUS],
  ['caucasus', SOUTH_CAUCASUS],
  ['former soviet union', FORMER_SOVIET_UNION],
  ['fsu', FORMER_SOVIET_UNION],
  ['eastern europe and central asia', [...FORMER_SOVIET_UNION, 'Mongolia', 'Turkey', 'Türkiye']],
  [
    'south asia',
    ['Afghanistan', 'Bangladesh', 'Bhutan', 'India', 'Maldives', 'Nepal', 'Pakistan', 'Sri Lanka'],
  ],
  [
    'southeast asia',
    [
      'Cambodia',
      'Indonesia',
      "Lao People's Democratic Republic",
      'Laos',
      'Malaysia',
      'Myanmar',
      'Philippines',
      'Singapore',
      'Thailand',
      'Timor-Leste',
      'Viet Nam',
      'Vietnam',
    ],
  ],
]);

/** A region's name folded: case, punctuation, a leading "the", trailing "countries" or "region". */
function regionKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /u, '')
    .replace(/ (?:countries|country|region|states)$/u, '');
}

/** "CIS and/or Central Asia" as its parts; a single name is one part. */
function parts(text: string): string[] {
  return text
    .split(/\s*(?:,|;|\/|\band\b|\bor\b)\s*/iu)
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

/**
 * The countries a filter's text stands for when it names a region we know —
 * the whole text first ("Eastern Europe and Central Asia" is one region), then
 * its parts ("CIS and/or Central Asia", "Central Asia or Mongolia"); null when
 * it names none.
 */
function regionCountries(required: string): readonly string[] | null {
  const whole = COUNTRY_REGIONS.get(regionKey(required));
  if (whole !== undefined) {
    return whole;
  }
  const named = parts(required);
  if (!named.some((part) => COUNTRY_REGIONS.has(regionKey(part)))) {
    return null;
  }
  return named.flatMap((part) => COUNTRY_REGIONS.get(regionKey(part)) ?? [part]);
}

/** Members some readers count in a region and others do not (the EBRD's Central Asia). */
const CONTESTED: ReadonlyMap<string, readonly string[]> = new Map([['central asia', ['MN', 'AF']]]);

/**
 * A record's country against a filter's country or region. Countries compare
 * by ISO code, never by words: "Sudan" is not "South Sudan", nor "Korea"
 * "North Korea". A region we know decides by membership; a name we cannot
 * place on either side ("Western Balkans", a country outside our table) is
 * open, never a refusal — only the same name written the same way matches.
 */
function countryMatch(declared: string, required: string): TextMatch {
  const declaredCode = countryCode(declared);
  const requiredCode = countryCode(required);
  if (declaredCode !== null && requiredCode !== null) {
    return declaredCode === requiredCode ? 'match' : 'mismatch';
  }
  const countries = requiredCode === null ? regionCountries(required) : null;
  if (countries !== null && declaredCode !== null) {
    if (countries.some((name) => countryCode(name) === declaredCode)) {
      return 'match';
    }
    const contested = CONTESTED.get(regionKey(required)) ?? [];
    return contested.includes(declaredCode) ? 'undecided' : 'mismatch';
  }
  return regionKey(declared) === regionKey(required) ? 'match' : 'undecided';
}

/**
 * Code fields that describe what a project was about. Whether one project is
 * "similar" to what a tender asks is a judgement (M3 §4): a code that differs
 * may still be close, so a mismatch here is left open — never a fail — and the
 * similarity review decides it. The firm's role or a funder is a fact instead.
 */
const SEMANTIC_FIELDS: ReadonlySet<string> = new Set(['sector', 'subsectors', 'services']);

/** Whether a mismatch on this field says nothing definite (see `SEMANTIC_FIELDS`). */
export function isSemanticField(field: string): boolean {
  return SEMANTIC_FIELDS.has(field);
}

/** Record fields whose values come from a profile vocabulary, by field name. */
const FIELD_VOCABULARIES: Readonly<Record<string, readonly ProfileVocabularyName[]>> = {
  sector: ['sectors'],
  client_type: ['client_types'],
  firm_role: ['firm_roles'],
  status: ['assignment_statuses', 'registration_statuses'],
  funder_type: ['funder_types'],
  contract_form: ['contract_forms'],
  system: ['registration_systems'],
  discipline: ['staff_disciplines'],
  code: ['certifications'],
  relationship: ['conflict_relationships'],
};

/**
 * A code field against a code: an ordinary, definite equality — both sides
 * were picked from one list, so a mismatch means a different thing, not a
 * different wording. A criterion naming a subsector against a project filed
 * under its sector is left open (the project's subsectors decide), and so is
 * free text stored before the field had a list. Null when not a code question.
 */
function codeMatch(field: string, declared: string, required: string): TextMatch | null {
  const vocabularies = Object.hasOwn(FIELD_VOCABULARIES, field) ? FIELD_VOCABULARIES[field] : [];
  const coded = (value: string): boolean =>
    (vocabularies ?? []).some((vocabulary) => isVocabularyCode(vocabulary, value));
  if (!coded(required)) {
    return null;
  }
  if (!coded(declared)) {
    // Text stored before the field had a list: read as the prose it is.
    return null;
  }
  if (declared === required) {
    return 'match';
  }
  return isSemanticField(field) ? 'undecided' : 'mismatch';
}

/**
 * A record's text field against a filter's text, as its field calls for:
 * countries understand the regions notices name, prose never fails on wording,
 * and every other field (a certificate's name, a language) is `matchText`.
 */
export function matchRecordText(field: string, declared: string, required: string): TextMatch {
  if (field === 'country') {
    return countryMatch(declared, required);
  }
  const coded = codeMatch(field, declared.trim(), required.trim());
  if (coded !== null) {
    return coded;
  }
  const match = matchText(declared, required);
  return NARRATIVE_FIELDS.has(field) && match === 'mismatch' ? 'undecided' : match;
}
