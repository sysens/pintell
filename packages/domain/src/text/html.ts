/**
 * Markup to text, by a small state machine rather than a DOM.
 *
 * This is canonicalisation, not sanitisation: nothing produced here is ever
 * rendered as HTML (see `canonical`). What it must get right is *where text
 * breaks*. A notice body is a run of `<p>` and `<li>` elements whose text often
 * omits the closing full stop, so a closing block tag becomes a sentence break;
 * without that the whole notice collapses into one "sentence" and every quote
 * is the entire document. Table cells and opening block tags become a space so
 * words in adjacent cells are not glued together; inline tags vanish so a word
 * split by `<span>` stays one word.
 */

export interface HtmlTag {
  readonly type: 'tag';
  /** Lower-cased element name. */
  readonly name: string;
  readonly closing: boolean;
}

export type HtmlToken = { readonly type: 'text'; readonly text: string } | HtmlTag;

/** Closing one of these ends a sentence; opening one only separates words. */
const SENTENCE_BLOCKS = new Set(
  (
    'p div li tr h1 h2 h3 h4 h5 h6 blockquote dd dt ul ol table caption pre section article ' +
    'header footer figcaption address'
  ).split(' '),
);

/** A line break in any spelling — `<br>`, `<br/>`, `<br class="x">` — ends a sentence. */
const BREAKS = new Set(['br', 'hr']);

/**
 * Cells separate words but do not end a sentence: a qualification table row
 * ("Average annual turnover | USD 5,000,000") has to stay one sentence for a
 * rule to read the threshold beside its topic.
 */
const SPACED = new Set(
  'td th tbody thead tfoot dl nav aside main figure fieldset legend'.split(' '),
);

/** Elements whose content is never visible text and cannot be the source of a quote. */
const RAW_TEXT_CLOSERS = new Map(
  ['script', 'style', 'template'].map((name) => [name, new RegExp(`</${name}[\\s/>]`, 'gi')]),
);

export const SENTENCE_BREAK = '. ';

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isNameChar(code: number): boolean {
  return isAsciiLetter(code) || (code >= 48 && code <= 57) || code === 45 || code === 58;
}

function isSpace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

interface Markup {
  readonly end: number;
  readonly tag: HtmlTag | null;
}

/**
 * The end of a tag starting at `start`, skipping quoted attribute values.
 *
 * A tag left open at the end of the input runs to the end and is dropped, as
 * an HTML5 tokenizer (and the legacy html5lib canonicaliser) does. Treating it
 * as literal text instead would mean rescanning from the next `<`, which is
 * quadratic on input such as `<a<a<a…`; this way every character is scanned
 * once whatever the markup.
 */
function scanTag(raw: string, start: number): Markup | null {
  const closing = raw[start + 1] === '/';
  let cursor = start + (closing ? 2 : 1);
  if (!isAsciiLetter(raw.charCodeAt(cursor))) {
    return null;
  }
  const nameStart = cursor;
  while (cursor < raw.length && isNameChar(raw.charCodeAt(cursor))) {
    cursor += 1;
  }
  const name = raw.slice(nameStart, cursor).toLowerCase();
  let expectingValue = false;
  while (cursor < raw.length) {
    const char = raw.charAt(cursor);
    if (char === '>') {
      return { end: cursor + 1, tag: { type: 'tag', name, closing } };
    }
    if ((char === '"' || char === "'") && expectingValue) {
      const close = raw.indexOf(char, cursor + 1);
      cursor = close < 0 ? raw.length : close + 1;
      expectingValue = false;
    } else {
      // A quote only delimits a value directly after `=`; elsewhere it is an
      // ordinary character, and treating it as a delimiter would swallow text.
      if (!isSpace(char)) {
        expectingValue = char === '=';
      }
      cursor += 1;
    }
  }
  return { end: raw.length, tag: null };
}

/** What a `<` at `start` opens, or null when it is a literal less-than sign. */
function scanMarkup(raw: string, start: number): Markup | null {
  if (raw.startsWith('<!--', start)) {
    const close = raw.indexOf('-->', start + 4);
    return { end: close < 0 ? raw.length : close + 3, tag: null };
  }
  const next = raw.charAt(start + 1);
  if (next === '!' || next === '?') {
    const close = raw.indexOf('>', start + 2);
    return { end: close < 0 ? raw.length : close + 1, tag: null };
  }
  return scanTag(raw, start);
}

function rawTextEnd(raw: string, name: string, from: number): number {
  const closer = RAW_TEXT_CLOSERS.get(name);
  if (closer === undefined) {
    return from;
  }
  closer.lastIndex = from;
  const found = closer.exec(raw);
  return found === null ? raw.length : found.index;
}

/** Splits markup into text runs and tags. Comments, doctypes and script bodies are dropped. */
export function tokenizeHtml(raw: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let textStart = 0;
  let cursor = 0;
  while (cursor < raw.length) {
    const open = raw.indexOf('<', cursor);
    if (open < 0) {
      break;
    }
    const markup = scanMarkup(raw, open);
    if (markup === null) {
      cursor = open + 1;
      continue;
    }
    if (open > textStart) {
      tokens.push({ type: 'text', text: raw.slice(textStart, open) });
    }
    cursor = markup.end;
    if (markup.tag !== null) {
      tokens.push(markup.tag);
      if (!markup.tag.closing) {
        cursor = rawTextEnd(raw, markup.tag.name, cursor);
      }
    }
    textStart = cursor;
  }
  if (textStart < raw.length) {
    tokens.push({ type: 'text', text: raw.slice(textStart) });
  }
  return tokens;
}

/** What a tag turns into in running text. */
export function tagSeparator(name: string, closing: boolean): string {
  if (BREAKS.has(name) || (closing && SENTENCE_BLOCKS.has(name))) {
    return SENTENCE_BREAK;
  }
  if (SENTENCE_BLOCKS.has(name) || SPACED.has(name)) {
    return ' ';
  }
  return '';
}

/** Markup with tags replaced by their separators. Character references are left encoded. */
export function htmlToText(raw: string): string {
  let text = '';
  for (const token of tokenizeHtml(raw)) {
    text += token.type === 'text' ? token.text : tagSeparator(token.name, token.closing);
  }
  return text;
}

/** How a block is rendered in the source pane. */
export type BlockTag = 'p' | 'h3' | 'h4' | 'li' | 'blockquote';

const RENDERED_AS = new Map<string, BlockTag>([
  ['h1', 'h3'],
  ['h2', 'h3'],
  ['h3', 'h3'],
  ['h4', 'h4'],
  ['h5', 'h4'],
  ['h6', 'h4'],
  ['li', 'li'],
  ['blockquote', 'blockquote'],
]);

export interface HtmlBlock {
  /** The innermost heading, list item or quotation opened in the block; `p` otherwise. */
  readonly tag: BlockTag;
  /** The block's text with tags replaced, not yet canonicalised. */
  readonly text: string;
}

/**
 * The pieces between sentence breaks, in document order.
 *
 * Cut at exactly the places `htmlToText` writes a sentence break, so that the
 * canonical form of each piece is a substring of the canonical form of the
 * whole — the source viewer relies on that to locate blocks rather than
 * rebuild them.
 */
export function splitHtmlBlocks(raw: string): HtmlBlock[] {
  const blocks: HtmlBlock[] = [];
  let text = '';
  let tag: BlockTag = 'p';
  const flush = (): void => {
    blocks.push({ tag, text });
    text = '';
    tag = 'p';
  };
  for (const token of tokenizeHtml(raw)) {
    if (token.type === 'text') {
      text += token.text;
      continue;
    }
    const separator = tagSeparator(token.name, token.closing);
    if (separator === SENTENCE_BREAK) {
      flush();
      continue;
    }
    text += separator;
    const rendered = token.closing ? undefined : RENDERED_AS.get(token.name);
    if (rendered !== undefined) {
      tag = rendered;
    }
  }
  flush();
  return blocks;
}
