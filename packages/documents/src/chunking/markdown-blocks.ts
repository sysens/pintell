import { type Block, block, descend } from './blocks.js';

/** ATX headings — `## 3.2 Financial Capacity`. */
const ATX = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
/** Setext underline (`===` or `---`) under a title line. */
const SETEXT = /^(=+|-+)\s*$/;
const FENCE = /^\s*(```|~~~)/;
/**
 * A table row: starts and ends with a pipe, or simply contains two.
 * Deliberately loose — exported tables often lack their outer pipes, and a
 * row that is not recognised is a row split away from its header.
 */
const TABLE_ROW = /^\s*\|.*\|\s*$|^[^|\n]*\|[^|\n]*\|/;
/** The separator under a table's header row: `|---|:--:|`. */
const TABLE_RULE = /^\s*\|?[\s:|-]{3,}\|?\s*$/;

function isTableRow(line: string): boolean {
  return line.trim() !== '' && TABLE_ROW.test(line);
}

/** 1 or 2 when `lines[index]` is a Setext heading, else 0. */
function setextLevel(lines: readonly string[], index: number): number {
  const line = lines[index] ?? '';
  const next = lines[index + 1];
  if (next === undefined || line.trim() === '') {
    return 0;
  }
  const rule = SETEXT.exec(next);
  // A run of hyphens under a table row is the table's rule, not a heading.
  if (rule === null || isTableRow(line)) {
    return 0;
  }
  return rule[1]?.startsWith('=') === true ? 1 : 2;
}

/**
 * Headings, paragraphs, tables and fenced code, in document order.
 *
 * A single pass rather than a Markdown library: the only questions asked are
 * "where does this section start" and "is this run of lines a table". Inline
 * formatting is left exactly as written — removing it would edit a document a
 * vendor is entitled to see quoted verbatim.
 */
export function blocksFromMarkdown(markdown: string): Block[] {
  const lines = markdown.split(/\r\n|\r|\n/);
  const blocks: Block[] = [];
  const path: string[] = [];
  let buffer: string[] = [];

  const flush = (): void => {
    const body = buffer.join('\n').trim();
    if (body !== '') {
      blocks.push(block(body, 'text', path));
    }
    buffer = [];
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (FENCE.test(line)) {
      // A fence runs to its closing marker or the end of the file, and is
      // emitted whole: a code or data block cut in half parses as neither.
      flush();
      const fence = [line];
      index += 1;
      while (index < lines.length) {
        const inner = lines[index] ?? '';
        fence.push(inner);
        index += 1;
        if (FENCE.test(inner)) {
          break;
        }
      }
      blocks.push(block(fence.join('\n'), 'code', path));
      continue;
    }

    const heading = ATX.exec(line);
    const setext = setextLevel(lines, index);
    if (heading !== null || setext > 0) {
      flush();
      const level = heading === null ? setext : (heading[1]?.length ?? 1);
      const title = heading === null ? line.trim() : (heading[2] ?? '').trim();
      // A Setext heading consumes its title and the rule under it.
      index += heading === null ? 2 : 1;
      descend(path, level, title);
      blocks.push(block(title, 'text', path, level));
      continue;
    }

    if (isTableRow(line)) {
      flush();
      const table: string[] = [];
      while (index < lines.length) {
        const row = lines[index] ?? '';
        if (!isTableRow(row) && !TABLE_RULE.test(row)) {
          break;
        }
        table.push(row.trimEnd());
        index += 1;
      }
      blocks.push(block(table.join('\n'), 'table', path));
      continue;
    }

    if (line.trim() === '') {
      flush();
    } else {
      buffer.push(line.trimEnd());
    }
    index += 1;
  }
  flush();
  return blocks;
}
