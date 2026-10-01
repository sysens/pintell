import { type CheerioAPI, load, loadBuffer } from 'cheerio';

import { localName, walkDom } from '../internal/dom.js';
import { asBuffer } from '../internal/hash.js';

/** Elements whose content is never document text. */
const SKIPPED = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'head',
  'svg',
  'iframe',
  'object',
  'embed',
  'canvas',
]);

/** Elements that end a line of text before and after themselves. */
const BLOCKS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'body',
  'caption',
  'center',
  'dd',
  'details',
  'dialog',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'section',
  'summary',
  'table',
  'tbody',
  'tfoot',
  'thead',
  'ul',
]);

const CELLS = new Set(['td', 'th']);

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Flattens a parsed HTML document into lines of text.
 *
 * Block elements become line breaks, scripts and styles are dropped, and every
 * table row becomes one line of ` | `-separated cells. The rows are the point:
 * qualification criteria live in tables far more often than in prose, and a
 * table flattened cell by cell loses which number belongs to which criterion.
 * A table nested inside a cell is folded into that cell's text.
 */
export function documentText($: CheerioAPI): string {
  const root = $.root()[0];
  if (root === undefined) {
    return '';
  }
  const lines: string[] = [];
  let inline = '';
  let preDepth = 0;
  let row: string[] | null = null;
  let cell: string | null = null;
  let nestedCells = 0;

  const flush = (): void => {
    if (preDepth > 0) {
      for (const line of inline.split(/\r?\n/)) {
        if (line.trim() !== '') {
          lines.push(line.trimEnd());
        }
      }
    } else {
      const text = collapse(inline);
      if (text !== '') {
        lines.push(text);
      }
    }
    inline = '';
  };

  walkDom(root, {
    enter: (element) => {
      const name = localName(element);
      if (SKIPPED.has(name)) {
        return false;
      }
      if (cell !== null) {
        if (CELLS.has(name)) {
          nestedCells += 1;
        } else if (name === 'br' || BLOCKS.has(name) || name === 'tr') {
          cell += ' ';
        }
        return true;
      }
      if (name === 'tr') {
        flush();
        row = [];
      } else if (CELLS.has(name) && row !== null) {
        cell = '';
      } else if (name === 'pre') {
        flush();
        preDepth += 1;
      } else if (name === 'br') {
        if (preDepth > 0) {
          inline += '\n';
        } else {
          flush();
        }
      } else if (BLOCKS.has(name)) {
        flush();
      }
      return true;
    },
    exit: (element) => {
      const name = localName(element);
      if (cell !== null) {
        if (!CELLS.has(name)) {
          if (BLOCKS.has(name) || name === 'tr') {
            cell += ' ';
          }
        } else if (nestedCells > 0) {
          nestedCells -= 1;
          cell += ' ';
        } else {
          row?.push(collapse(cell));
          cell = null;
        }
        return;
      }
      if (name === 'tr' && row !== null) {
        if (row.some((value) => value !== '')) {
          lines.push(row.join(' | '));
        }
        row = null;
      } else if (name === 'pre') {
        flush();
        preDepth = Math.max(0, preDepth - 1);
      } else if (BLOCKS.has(name)) {
        flush();
      }
    },
    text: (data) => {
      if (cell !== null) {
        cell += data;
      } else if (row === null) {
        inline += data;
      }
    },
  });
  flush();
  return lines.join('\n');
}

/** Text of an HTML string (mammoth's output, a notice body). */
export function htmlToText(html: string): string {
  return documentText(load(html));
}

/**
 * Text of HTML bytes, decoded the way a browser would: byte-order mark, then
 * the transport charset, then a `<meta charset>` in the head, then UTF-8. The
 * spec's own last resort is windows-1252, which turns every UTF-8 page without
 * a declaration into mojibake; UTF-8 is what those pages actually are.
 */
export function htmlBytesToText(bytes: Uint8Array, charset: string | null): string {
  const $ = loadBuffer(asBuffer(bytes), {
    encoding:
      charset === null
        ? { defaultEncoding: 'utf-8' }
        : { defaultEncoding: 'utf-8', transportLayerEncodingLabel: charset },
  });
  return documentText($);
}
