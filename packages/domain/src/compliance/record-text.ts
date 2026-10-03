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

function countryMatch(declared: string, required: string): TextMatch {
  const direct = matchText(declared, required);
  const countries = direct === 'match' ? null : regionCountries(required);
  if (countries === null) {
    return direct;
  }
  // A region we know, and the country is in it or definitely outside it.
  return countries.some((name) => matchText(declared, name) === 'match') ? 'match' : 'mismatch';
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
  const match = matchText(declared, required);
  return NARRATIVE_FIELDS.has(field) && match === 'mismatch' ? 'undecided' : match;
}
