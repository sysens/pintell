/*
 * Legal-form words that say nothing about who a supplier is: "LLC Temir Yo'l"
 * and "Temir Yo'l LLC" should both read "TY". Compared upper-cased, without
 * dots, so "L.L.C." and "Ltd." match too.
 */
const LEGAL_FORMS = new Set([
  'AO',
  'CJSC',
  'CO',
  'CORP',
  'GMBH',
  'INC',
  'JSC',
  'JV',
  'LLC',
  'LLP',
  'LTD',
  'OAO',
  'OJSC',
  'OOO',
  'PLC',
  'SA',
  'SRL',
  'TOO',
  'ZAO',
  'АО',
  'ОАО',
  'ООО',
  'ТОО',
  'ЗАО',
  'MCHJ',
  'QK',
  'AJ',
]);

/** Multi-word legal forms, removed before the name is split into words. */
const LEGAL_PHRASES =
  /\b(joint[\s-]+stock\s+company|limited\s+liability\s+company|private\s+limited|company\s+limited|joint\s+venture)\b/giu;

/**
 * One or two letters standing for a person or an organisation, for the avatar
 * shown when there is no picture: the first letters of the first two words
 * that are not a legal form. Quotes, brackets and punctuation are ignored.
 */
export function initialsOf(name: string): string {
  const words = name
    .replace(LEGAL_PHRASES, ' ')
    .split(/[^\p{L}\p{N}.]+/u)
    .map((word) => word.replace(/\./g, ''))
    .filter((word) => word !== '' && !LEGAL_FORMS.has(word.toLocaleUpperCase()));
  const letters = words
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('');
  if (letters !== '') {
    return letters.toLocaleUpperCase();
  }
  return (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase();
}
