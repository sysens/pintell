import { type CheerioAPI, type contains, load } from 'cheerio';

/** A parsed document node. Named through cheerio so `domhandler` need not be a dependency. */
export type DomNode = Parameters<typeof contains>[0];

/** Elements whose text is code or styling, never content a reader sees. */
const NON_CONTENT_ELEMENTS = new Set(['script', 'style', 'template', 'noscript']);

/** A parsed HTML page plus an id index built once, since the parsers look up hundreds of ids. */
export interface HtmlDocument {
  readonly $: CheerioAPI;
  /** The first element carrying each id, as `document.getElementById` would return it. */
  readonly byId: (id: string) => DomNode | undefined;
  readonly ids: readonly string[];
}

/** Parses HTML with the spec-compliant parser browsers use (parse5). */
export function parseHtml(html: string): HtmlDocument {
  const $ = load(html);
  const index = new Map<string, DomNode>();
  $('[id]').each((_, element) => {
    const id = $(element).attr('id');
    if (id !== undefined && !index.has(id)) {
      index.set(id, element);
    }
  });
  return { $, byId: (id) => index.get(id), ids: [...index.keys()] };
}

/** Options for {@link textChunks}. */
export interface TextOptions {
  /** Subtrees to leave out, e.g. navigation chrome inside a content block. */
  readonly skip?: (node: DomNode) => boolean;
}

/**
 * The trimmed, non-empty text runs under `node`, in document order — what
 * BeautifulSoup's `get_text(sep, strip=True)` walks. Script and style content is
 * excluded, as a browser excludes it from what it renders.
 */
export function textChunks(node: DomNode | undefined, options: TextOptions = {}): string[] {
  const chunks: string[] = [];
  if (node !== undefined) {
    collect(node, chunks, options);
  }
  return chunks;
}

function collect(node: DomNode, chunks: string[], options: TextOptions): void {
  if (options.skip?.(node) === true) {
    return;
  }
  if (node.nodeType === 3) {
    const text = node.data.trim();
    if (text !== '') {
      chunks.push(text);
    }
    return;
  }
  if (!('children' in node)) {
    return;
  }
  if ('name' in node && NON_CONTENT_ELEMENTS.has(node.name.toLowerCase())) {
    return;
  }
  for (const child of node.children) {
    collect(child, chunks, options);
  }
}

/** Text under `node` with every whitespace run collapsed to one space. */
export function textOf(node: DomNode | undefined, options: TextOptions = {}): string {
  return textChunks(node, options).join(' ').replace(/\s+/gu, ' ').trim();
}

/** Text under `node` as its separate non-empty lines. For prose; punctuation is kept. */
export function linesOf(node: DomNode | undefined, options: TextOptions = {}): string[] {
  return textChunks(node, options)
    .join('\n')
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** An attribute of an element node, or undefined. */
export function attr($: CheerioAPI, node: DomNode | undefined, name: string): string | undefined {
  return node === undefined ? undefined : $(node).attr(name);
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/**
 * Decodes character references left in an attribute after parsing.
 *
 * The parser decodes an attribute once. OA Framework double-encodes the quotes
 * inside its `onclick` handlers on some pages (`&amp;#39;`), and a token regex
 * that expects `'` then silently matches nothing, so handlers get one more pass.
 */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/giu, (whole, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}
