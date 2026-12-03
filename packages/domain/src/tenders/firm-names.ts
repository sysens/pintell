import { transliterate } from '../compliance/sanctions/names.js';
import { legalForms } from './firm-forms.js';
import { turkishWords } from './firm-turkish.js';
import { canonicalCountry } from './regions.js';
import { foldAccents } from './text.js';

/** A firm's name reduced to what two spellings of it share. */
export interface FirmName {
  /** Every word, folded, legal forms included. */
  readonly full: string;
  /** `full` without the legal forms at its start and end; '' when nothing is left. */
  readonly core: string;
  /**
   * Where every dropped form exists ("GmbH": de, at, ch, li), or null when
   * they say nothing: English forms only, or forms that exist nowhere together
   * ("AO TechnoServ A/S", where "A/S" is part of the brand).
   */
  readonly places: readonly string[] | null;
}

/** Cyrillic letters that pass for Latin ones inside a Latin word ("сompany", "LLС"). */
const LOOKALIKES: Readonly<Record<string, string>> = {
  а: 'a',
  в: 'b',
  с: 'c',
  е: 'e',
  н: 'h',
  і: 'i',
  ј: 'j',
  к: 'k',
  м: 'm',
  о: 'o',
  р: 'p',
  ѕ: 's',
  т: 't',
  х: 'x',
  у: 'y',
};

/** Spellings of one word that banks and bidders both use. Translations are not here. */
const SAME_WORD: Readonly<Record<string, string>> = {
  grup: 'group',
  grupp: 'group',
  gruppa: 'group',
  gruppe: 'group',
  groupe: 'group',
  grupo: 'group',
  injiniring: 'engineering',
  inzhiniring: 'engineering',
  enjiniring: 'engineering',
  konsalting: 'consulting',
  consalting: 'consulting',
  servis: 'service',
};

const LATIN = /[a-z]/;
const CYRILLIC = /\p{Script=Cyrillic}/u;

function latinWord(word: string): string {
  if (LATIN.test(word) && CYRILLIC.test(word)) {
    return word.replace(/\p{Script=Cyrillic}/gu, (char) => LOOKALIKES[char] ?? char);
  }
  return transliterate(word);
}

/**
 * The sounds transliterations disagree on, as the sanctions key merges them:
 * Tajik and Uzbek "kh", "h" and "x", Uzbek "q" and "k", "w" and "v".
 */
function foldLetters(token: string): string {
  const word = SAME_WORD[token] ?? token;
  return word.replace(/kh/g, 'h').replace(/x/g, 'h').replace(/q/g, 'k').replace(/w/g, 'v');
}

const FORMS = legalForms(foldLetters);

function startsWith(tokens: readonly string[], prefix: readonly string[]): boolean {
  return prefix.every((token, index) => tokens[index] === token);
}

function endsWith(tokens: readonly string[], suffix: readonly string[]): boolean {
  const offset = tokens.length - suffix.length;
  return suffix.every((token, index) => tokens[offset + index] === token);
}

/** Where every national form exists; null when there is none, or no such place. */
function commonPlaces(forms: readonly (readonly string[])[]): readonly string[] | null {
  const national = forms.filter((where) => where.length > 0);
  const [first, ...rest] = national;
  if (first === undefined) {
    return null;
  }
  const common = first.filter((place) => rest.every((where) => where.includes(place)));
  return common.length === 0 ? null : common;
}

function words(text: string): string[] {
  return text.split(/[^a-z0-9]+/).filter((token) => token !== '');
}

/**
 * Folded words: Cyrillic in Latin, accents and Turkish dotless i folded,
 * apostrophes and dots inside abbreviations deleted ("L.L.C.", "O'Neil"),
 * "&" read as "and", and the letters transliterations disagree on merged.
 * A Turkish name has its short forms written out instead, its dots read as
 * word breaks ("İNŞ.TAAH." is "insaat taahhut"; `turkishWords`). Words in
 * other scripts (Arabic, Chinese) drop out.
 */
export function firmTokens(name: string): string[] {
  const latin = name.toLowerCase().split(/(\s+)/).map(latinWord).join('');
  const folded = foldAccents(latin)
    .replace(/['‘’`ʼʻ]/g, '')
    .replace(/&/g, ' and ');
  const tokens = turkishWords(words(folded)) ?? words(folded.replace(/\./g, ''));
  return tokens.map(foldLetters);
}

/**
 * The name with its legal forms dropped: one form at the start, if filings
 * print it there ("LLC", "ООО"), and every form at the end ("Co., Ltd.").
 * Forms inside the name stay: in "Strabag AG and Strabag d.o.o." they tell
 * two consortia apart. A name that is nothing but a form keeps it.
 */
export function firmName(name: string): FirmName {
  let tokens = firmTokens(name);
  const full = tokens.join(' ');
  const dropped: (readonly string[])[] = [];
  const lead = FORMS.find(
    (entry) =>
      entry.leading && tokens.length > entry.tokens.length && startsWith(tokens, entry.tokens),
  );
  if (lead !== undefined) {
    tokens = tokens.slice(lead.tokens.length);
    dropped.push(lead.where);
  }
  for (;;) {
    const tail = FORMS.find(
      (entry) => tokens.length > entry.tokens.length && endsWith(tokens, entry.tokens),
    );
    if (tail === undefined) {
      break;
    }
    tokens = tokens.slice(0, tokens.length - tail.tokens.length);
    dropped.push(tail.where);
  }
  return { full, core: tokens.join(' '), places: commonPlaces(dropped) };
}

/** Values the country column carries that name no country. */
const NOT_A_COUNTRY = new Set(['', 'world', 'stateless', 'not applicable', 'n a', 'na']);

/**
 * A bidder's printed country as a comparable key, or null when it names none.
 * EBRD prints a whole address ("Moscow, Russian Federation (the), 109052"):
 * its last part without digits is the country. A parse that put another field
 * here ("Reason For Rejection: …", "JVCA? No") reads as no country.
 */
export function firmCountry(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined || /[:?]/.test(raw)) {
    return null;
  }
  let text = raw;
  if (/\d/.test(text)) {
    const parts = text.split(',').filter((part) => part.trim() !== '' && !/\d/.test(part));
    text = parts.at(-1) ?? '';
  }
  const key = foldAccents(canonicalCountry(text.replace(/\(the\)/gi, ' ')))
    .replace(/[^a-z]+/g, ' ')
    .replace(/\bthe\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return NOT_A_COUNTRY.has(key) ? null : key;
}
