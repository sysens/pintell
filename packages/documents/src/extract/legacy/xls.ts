import { ensureError } from '@pintell/contracts';
import { read, type ParsingOptions, utils } from 'xlsx';

import { TextCollector } from '../text-cap.js';
import type { ExtractionOutcome } from '../types.js';

/** Empty cells kept between two filled ones, as the XLSX extractor keeps them. */
const MAX_GAP_CELLS = 8;

/**
 * Text only: cached values as the file shows them, never a formula evaluated,
 * no styles, no macros (`bookVBA`), no embedded files, no external links.
 */
const TEXT_ONLY: ParsingOptions = {
  type: 'buffer',
  dense: true,
  cellFormula: false,
  cellHTML: false,
  cellNF: false,
  cellStyles: false,
  cellDates: false,
  cellText: true,
  sheetStubs: false,
  bookVBA: false,
  bookFiles: false,
  bookDeps: false,
  WTF: false,
};

const ENCRYPTED = /encrypt|password/iu;

/** One row as ` | `-separated cells, a long run of empty cells shortened. */
function rowLine(cells: readonly string[]): string {
  const line: string[] = [];
  let gap = 0;
  for (const cell of cells) {
    const text = cell.replace(/\s+/gu, ' ').trim();
    if (text === '') {
      gap += 1;
      continue;
    }
    if (line.length > 0) {
      line.push(...Array<string>(Math.min(gap, MAX_GAP_CELLS)).fill(''));
    }
    line.push(text);
    gap = 0;
  }
  return line.join(' | ');
}

/**
 * Text of an Excel `.xls` workbook, binary (BIFF) or XML Spreadsheet 2003,
 * laid out as the XLSX extractor lays it out: a `Sheet: <name>` line, then
 * one line per row.
 */
export function extractXls(bytes: Uint8Array, maxChars: number): ExtractionOutcome {
  const collector = new TextCollector(maxChars);
  try {
    const workbook = read(Buffer.from(bytes), TEXT_ONLY);
    for (const name of workbook.SheetNames) {
      const sheet = workbook.Sheets[name];
      if (collector.full) {
        break;
      }
      if (sheet === undefined) {
        continue;
      }
      collector.add(`Sheet: ${name}\n`);
      const rows = utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        raw: false,
        defval: '',
        blankrows: false,
      });
      for (const row of rows) {
        const line = rowLine(row);
        if (line !== '') {
          collector.add(`${line}\n`);
        }
      }
      collector.add('\n');
    }
  } catch (caught) {
    const detail = ensureError(caught).message;
    return {
      kind: 'failed',
      format: 'xls',
      reason: ENCRYPTED.test(detail) ? 'encrypted' : 'malformed',
      detail,
    };
  }
  const { text, truncated } = collector.finish();
  return {
    kind: 'ok',
    extraction: { format: 'xls', text, pageCount: null, hasTextLayer: text.length > 0, truncated },
  };
}
