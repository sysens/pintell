/**
 * Text helpers private to the tender parsers.
 *
 * They live here rather than in `src/text` on purpose: that module canonicalises
 * text for the grounding pipeline, where a changed byte moves a highlight. The
 * keyword tables and parsers below need their own, cruder folding, and neither
 * side should change under the other's feet.
 */

/** Letters NFKD cannot split into base + mark, so they survive mark removal. */
const UNDECOMPOSABLE: Readonly<Record<string, string>> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  ø: 'o',
  đ: 'd',
  ł: 'l',
  ı: 'i',
};

/** Marks on a Latin base only: Cyrillic `й` and `ё` are letters, not accented `и` and `е`. */
const LATIN_MARKS = /(\p{Script=Latin})\p{M}+/gu;
const UNDECOMPOSABLE_RE = /[œæßøđłı]/g;
const NON_ALPHANUMERIC = /[^a-z0-9]+/g;

/**
 * Lowercases and strips Latin accents and ligatures. `œuvre` in "mise en œuvre"
 * is the case that forced the ligature table: the legacy fold missed it and the
 * French management rules never saw the word.
 */
export function foldAccents(text: string): string {
  // Lowercased after the compatibility split too: NFKD turns `№` into `No`.
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(LATIN_MARKS, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(UNDECOMPOSABLE_RE, (letter) => UNDECOMPOSABLE[letter] ?? letter);
}

/**
 * The flat token stream both keyword classifiers score against: folded, and
 * every run of non-alphanumerics reduced to one space. Keyword phrases go
 * through the same function, so a table entry and the text it must match can
 * never disagree about punctuation (the legacy `non-consulting` entry never
 * matched anything because only the text lost its hyphen).
 */
export function normaliseForKeywords(text: string): string {
  return foldAccents(text).replace(NON_ALPHANUMERIC, ' ');
}

/** Collapses every whitespace run (including no-break spaces) to one space. */
export function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\xa0',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  deg: '°',
  copy: '©',
  reg: '®',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  aacute: 'á',
  acirc: 'â',
  atilde: 'ã',
  auml: 'ä',
  ccedil: 'ç',
  iacute: 'í',
  icirc: 'î',
  ntilde: 'ñ',
  oacute: 'ó',
  ocirc: 'ô',
  otilde: 'õ',
  ouml: 'ö',
  uacute: 'ú',
  ucirc: 'û',
  uuml: 'ü',
};

const ENTITY_RE = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z]{2,8});/g;

/**
 * Decodes the character references upstream leaves in text: `&amp;` inside a
 * query string (six of twenty-nine live notices carried one, and a browser
 * handed `&amp;` gets a broken link), `&nbsp;` padding, and the accented
 * letters French and Spanish notices spell out. One pass, so `&amp;lt;` becomes
 * `&lt;` and not `<`. Unknown names are left as written.
 */
export function decodeEntities(text: string): string {
  return text.replace(ENTITY_RE, (whole, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const codePoint = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      const valid =
        codePoint > 0 && codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff);
      return valid ? String.fromCodePoint(codePoint) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/** Escapes a literal for use inside a `RegExp` source. */
export function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Empty or whitespace-only strings become null; everything else is trimmed. */
export function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}
