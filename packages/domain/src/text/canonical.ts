import { decodeEntities } from './entities.js';
import { htmlToText } from './html.js';

/**
 * One canonical form for source text, shared by extraction and verification.
 *
 * Every extracted requirement carries a quote copied from its source, and the
 * grounding verifier later searches the source for that quote. If the two
 * sides normalised differently, correct extractions would be reported as
 * hallucinations and the grounding rate would be wrong in the direction that
 * helps no one. So there is exactly one function, both sides call it, and
 * quotes are verbatim *with respect to the canonical form* rather than to the
 * raw bytes. A notice body, for instance, carries runs of `&nbsp;` between
 * clause numbers and `&rsquo;` wherever an apostrophe belongs; a quote copied
 * from it would never be found in a PDF of the same document without this.
 *
 * The output is plain text, never HTML: entity-encoded markup survives as
 * literal characters (`&lt;script&gt;` becomes `<script>`), which is harmless
 * in a string rendered by React and is the reason this must not build markup.
 */

/**
 * Typographic characters that mean the same as an ASCII one. The same notice
 * uses both ' and ’, Russian text quotes with « », and Uzbek Latin writes oʻ
 * and gʻ with modifier letters that keyboards replace with an apostrophe — a
 * quote differing from its source by one of these is still the same quote.
 */
const LOOKALIKES = new Map<string, string>([
  // apostrophes and single quotes, including Uzbek oʻ/gʻ and the tutuq belgisi
  ['\u{2018}', "'"],
  ['\u{2019}', "'"],
  ['\u{201A}', "'"],
  ['\u{201B}', "'"],
  ['\u{2032}', "'"],
  ['\u{02BB}', "'"],
  ['\u{02BC}', "'"],
  ['\u{00B4}', "'"],
  ['\u{2039}', "'"],
  ['\u{203A}', "'"],
  // double quotes and guillemets
  ['\u{201C}', '"'],
  ['\u{201D}', '"'],
  ['\u{201E}', '"'],
  ['\u{2033}', '"'],
  ['\u{00AB}', '"'],
  ['\u{00BB}', '"'],
  // hyphens, dashes and the minus sign
  ['\u{2010}', '-'],
  ['\u{2011}', '-'],
  ['\u{2012}', '-'],
  ['\u{2013}', '-'],
  ['\u{2014}', '-'],
  ['\u{2015}', '-'],
  ['\u{2212}', '-'],
  // fixed-width and non-breaking spaces
  ['\u{00A0}', ' '],
  ['\u{2007}', ' '],
  ['\u{2009}', ' '],
  ['\u{202F}', ' '],
  ['\u{2026}', '...'],
]);

const LOOKALIKE_RE = new RegExp(`[${[...LOOKALIKES.keys()].join('')}]`, 'gu');

function foldLookalikes(text: string): string {
  return text.replace(LOOKALIKE_RE, (char) => LOOKALIKES.get(char) ?? char);
}

/**
 * Characters with no visible form. A PDF text layer sprinkles soft hyphens and
 * zero-width spaces through words; left in, they make a visibly identical
 * quote unfindable.
 */
const INVISIBLE_RE = /[\u{00AD}\u{200B}-\u{200D}\u{2060}\u{FEFF}]/gu;

/**
 * A word a PDF hyphenated across a line break: "con-\ntractor", or with a
 * soft hyphen, "con\u{00AD}\ntractor". The text layer keeps the break, a model
 * copying the sentence writes "contractor", and a correct quote was reported
 * as a hallucination. Joined only between two lower-case letters, so
 * "Joint-\nVenture", a dash before a new list item and a number range stay
 * as they are. Runs before the whitespace collapse, which would erase the
 * line break that tells a hyphenation from a hyphen.
 */
const LINE_BREAK_HYPHEN_RE = /(\p{Ll})[-\u{00AD}][ \t]*\r?\n[ \t]*(\p{Ll})/gu;

/**
 * Footnote markers the World Bank's templates leave in the notice body —
 * "joint venture member[1]" is a real string from a real notice. Removed
 * because they land in the middle of the exact phrases the rules match on.
 */
const FOOTNOTE_RE = /\[\d{1,2}\]/g;

/** JavaScript's `\s` plus the separators Python's `str.isspace` also counts. */
// eslint-disable-next-line no-control-regex -- U+001C–U+001F are whitespace to the legacy canonicaliser
const WHITESPACE_RE = /[\s\x1C-\x1F\x85]+/g;

/**
 * A full stop left standing alone by a sentence break after trailing space
 * ("Project </p>" reads "Project . "). Joined to the word before it so a quote
 * copied across that boundary reads "Project. Credit" on both sides.
 */
const DETACHED_STOP_RE = / \.(?= |$)/g;

/**
 * Runs of full stops left where a paragraph already ended in punctuation and
 * its closing tag added another. Collapsed last, so the sentence splitter sees
 * one boundary rather than several.
 */
const STOP_RUN_RE = /(?:\.\s*){2,}/g;

/** Breaks written by empty paragraphs before any text ("<p> </p>" alone reads "."). */
const LEADING_STOPS_RE = /^(?:\.(?:\s+|$))+/;

/** The line break `LINE_BREAK_HYPHEN_RE` reads; any other break folds into a space as before. */
const LINE_BREAK_RE = /\r?\n/;

/** A line ending in a hyphen after a lower-case letter: with a break after it, a hyphenation. */
const HYPHEN_END_RE = /\p{Ll}-$/u;
const LOWER_START_RE = /^\p{Ll}/u;

/** The steps of `canonicalPlain` that keep line breaks: the characters, before any space is folded. */
function canonicalCharacters(text: string): string {
  let result = decodeEntities(text);
  // Notice bodies that went through two HTML-producing systems carry doubly
  // escaped references (`&amp;nbsp;`); one pass leaves `&nbsp;` in the output.
  if (result.includes('&')) {
    result = decodeEntities(result);
  }
  // Folded on both sides of NFKC: before, because NFKC turns ´ into a space
  // plus a combining accent and ″ into two primes; after, because NFKC maps
  // full-width and small forms onto the typographic characters folded here.
  result = foldLookalikes(foldLookalikes(result).normalize('NFKC'));
  result = result.replace(LINE_BREAK_HYPHEN_RE, '$1$2');
  result = result.replace(INVISIBLE_RE, '');
  return result.replace(FOOTNOTE_RE, '');
}

/**
 * Normalises text that is already free of markup. Exposed for the pieces of a
 * document that are cut before canonicalisation (source-view blocks, PDF
 * lines) so they go through exactly the same steps as the whole.
 */
export function canonicalPlain(text: string): string {
  let result = canonicalCharacters(text).replace(WHITESPACE_RE, ' ');
  result = result.replace(DETACHED_STOP_RE, '.');
  result = result.replace(STOP_RUN_RE, '. ');
  return result.trim().replace(LEADING_STOPS_RE, '');
}

/**
 * The one form quotes are verbatim against.
 *
 * Order matters: block tags become sentence breaks *before* tags are dropped
 * (otherwise unrelated clauses merge and a rule reads a threshold from one
 * paragraph and quotes another), and entities are decoded *after* tags are
 * dropped (`&rsquo;` has to become a character before it can be folded to an
 * ASCII apostrophe, and encoded markup must stay text).
 */
export function canonical(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') {
    return '';
  }
  return canonicalPlain(htmlToText(raw));
}

/**
 * The form a model reads a document in: `canonical`, line by line. Each line
 * is canonical and the line breaks stay, so a table keeps its rows. Folded
 * into one run, a table has no sentence end, and the model, told to quote one
 * sentence per item, returned one row of an eleven-row staffing table
 * (EBRD-36513076, 2026-12-02); shown with its rows it returned all eleven.
 * Blank lines go: they carry nothing a quote could need.
 *
 * Quotes are still checked against `canonical`, never against this form, and
 * `canonical(canonicalLines(raw))` is `canonical(raw)`: a quote copied from one
 * line, or across lines, is found by the same exact match. To keep that so, a
 * break `canonical` did not read as a hyphenation ("atrof-" at a page end,
 * then "muhitga"; or one with a blank line between) stays a space: written as
 * a line break, a second pass would join the two words.
 */
export function canonicalLines(raw: string | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') {
    return '';
  }
  const lines: string[] = [];
  for (const piece of canonicalCharacters(htmlToText(raw)).split(LINE_BREAK_RE)) {
    const line = piece.replace(WHITESPACE_RE, ' ').trim();
    const last = lines.at(-1);
    if (line === '') {
      continue;
    }
    if (last !== undefined && HYPHEN_END_RE.test(last) && LOWER_START_RE.test(line)) {
      lines[lines.length - 1] = `${last} ${line}`;
    } else {
      lines.push(line);
    }
  }
  return lines.join('\n');
}
