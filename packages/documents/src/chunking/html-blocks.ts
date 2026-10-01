import { load } from 'cheerio';

import { docxToHtml, preflightOfficeZip } from '../extract/docx.js';
import { localName, walkDom } from '../internal/dom.js';
import { type Block, block, descend } from './blocks.js';

const HEADINGS: ReadonlyMap<string, number> = new Map([
  ['h1', 1],
  ['h2', 2],
  ['h3', 3],
  ['h4', 4],
  ['h5', 5],
  ['h6', 6],
]);
const BREAKS = new Set([
  'p',
  'div',
  'li',
  'br',
  'tr',
  'section',
  'article',
  'blockquote',
  'pre',
  'dd',
  'dt',
  'header',
  'footer',
  'main',
  'aside',
  'figcaption',
  'address',
]);
const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'head', 'svg']);
const CELLS = new Set(['td', 'th']);

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** One table as pipe rows, with a rule under the first row (the header). */
function rowsToPipes(rows: readonly (readonly string[])[]): string {
  const lines = rows
    .filter((row) => row.some((cell) => cell !== ''))
    .map((row) => `| ${row.join(' | ')} |`);
  const [header, ...rest] = lines;
  if (header === undefined) {
    return '';
  }
  const width = Math.max(1, ...rows.map((row) => row.length));
  const rule = `|${Array<string>(width).fill(' --- ').join('|')}|`;
  return [header, rule, ...rest].join('\n');
}

/**
 * Headings, paragraphs and tables out of HTML, in document order, every
 * `<table>` kept as a grid.
 *
 * Tables are rendered rather than flattened because the shape is the
 * information: a qualification matrix is criterion against requirement, and
 * its cells in reading order are only a list of numbers. A table nested in a
 * cell is folded into that cell (the legacy collector reset its row list on
 * a nested table and lost the outer rows). Parsing is forgiving (parse5):
 * this reads what a borrower's office software exported, and a strict
 * parser's only job on those would be to fail.
 */
export function blocksFromHtml(html: string): Block[] {
  const root = load(html).root()[0];
  if (root === undefined) {
    return [];
  }
  const blocks: Block[] = [];
  const path: string[] = [];
  let text = '';
  let heading = 0;
  let tableDepth = 0;
  let rows: string[][] = [];
  let cells: string[] | null = null;
  let cell: string | null = null;
  let nestedCells = 0;

  const flushText = (): void => {
    const body = collapse(text);
    text = '';
    if (body === '') {
      return;
    }
    if (heading > 0) {
      descend(path, heading, body);
      blocks.push(block(body, 'text', path, heading));
    } else {
      blocks.push(block(body, 'text', path));
    }
  };

  walkDom(root, {
    enter: (element) => {
      const name = localName(element);
      if (SKIPPED.has(name)) {
        return false;
      }
      if (name === 'table') {
        if (tableDepth === 0) {
          flushText();
          rows = [];
        }
        tableDepth += 1;
      } else if (tableDepth > 0) {
        if (cell !== null) {
          nestedCells += CELLS.has(name) ? 1 : 0;
          cell += BREAKS.has(name) ? ' ' : '';
        } else if (name === 'tr') {
          cells = [];
        } else if (CELLS.has(name) && cells !== null) {
          cell = '';
        }
      } else if (HEADINGS.has(name)) {
        flushText();
        heading = HEADINGS.get(name) ?? 0;
      } else if (BREAKS.has(name)) {
        flushText();
      }
      return true;
    },
    exit: (element) => {
      const name = localName(element);
      if (name === 'table') {
        tableDepth -= 1;
        if (tableDepth === 0) {
          const rendered = rowsToPipes(rows);
          rows = [];
          if (rendered !== '') {
            blocks.push(block(rendered, 'table', path));
          }
        } else if (cell !== null) {
          cell += ' ';
        }
      } else if (tableDepth > 0) {
        if (cell !== null && CELLS.has(name) && nestedCells > 0) {
          nestedCells -= 1;
          cell += ' ';
        } else if (cell !== null && CELLS.has(name)) {
          cells?.push(collapse(cell));
          cell = null;
        } else if (cell !== null) {
          cell += BREAKS.has(name) ? ' ' : '';
        } else if (name === 'tr' && cells !== null) {
          rows.push(cells);
          cells = null;
        }
      } else if (HEADINGS.has(name)) {
        flushText();
        heading = 0;
      } else if (BREAKS.has(name)) {
        flushText();
      }
    },
    text: (data) => {
      if (cell !== null) {
        cell += data;
      } else if (tableDepth === 0) {
        text += data;
      }
    },
  });
  flushText();
  return blocks;
}

/**
 * A Word document as blocks: mammoth maps `Heading n` (and `Title`) styles to
 * `<h1>`…`<h6>` and keeps tables as tables, in body order — which python-docx
 * did not hand over directly, the reason the legacy code walked raw XML.
 *
 * Throws when the file is not a readable DOCX; the caller falls back to the
 * sentence chunker over whatever text extraction produced.
 */
export async function blocksFromDocx(bytes: Uint8Array): Promise<Block[]> {
  const preflight = preflightOfficeZip(bytes);
  if (!preflight.ok) {
    throw new Error(`cannot read DOCX structure: ${preflight.detail}`);
  }
  return blocksFromHtml(await docxToHtml(bytes));
}
