/**
 * RFC 4180 reading and writing for the operator spreadsheet round trip, ported from
 * `@pintell/domain` (`tenders/csv.ts`), which front ends may not import. Keep the two in
 * step: the API reads what this screen validates.
 *
 * Operators edit the export in Excel, and Excel in a Russian or Uzbek locale saves with
 * `;` as the separator and a UTF-8 byte-order mark, so both are handled rather than
 * rejected as a malformed file.
 */

export type CsvDelimiter = ',' | ';' | '\t';

export interface CsvRecord {
  /** The physical line the record starts on, 1-based, for error messages. */
  readonly line: number;
  readonly cells: readonly string[];
}

export type CsvParseResult =
  | { readonly ok: true; readonly records: readonly CsvRecord[] }
  | { readonly ok: false; readonly reason: 'unterminated_quote'; readonly line: number };

/** Excel reads a file as UTF-8 only when it starts with a byte-order mark. */
export const CSV_BOM = '\u{feff}';

const BOM = /^\u{feff}/u;

export function stripBom(text: string): string {
  return text.replace(BOM, '');
}

/** Picks the separator the header line uses most (a comma on a tie). */
export function detectDelimiter(text: string): CsvDelimiter {
  const header = stripBom(text).split(/\r\n|\r|\n/, 1)[0] ?? '';
  const count = (char: string): number => header.split(char).length - 1;
  const candidates: readonly CsvDelimiter[] = [',', ';', '\t'];
  return candidates.reduce<CsvDelimiter>(
    (best, char) => (count(char) > count(best) ? char : best),
    ',',
  );
}

/** Parses CSV text into records; quoted fields may hold separators, quotes (`""`) and newlines. */
export function parseCsv(text: string, delimiter: CsvDelimiter = ','): CsvParseResult {
  const source = stripBom(text);
  const records: CsvRecord[] = [];
  let cells: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;

  const endField = (): void => {
    cells.push(field);
    field = '';
  };
  const endRecord = (): void => {
    endField();
    records.push({ line: recordLine, cells });
    cells = [];
  };

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index] ?? '';
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        if (char === '\n' || (char === '\r' && source[index + 1] !== '\n')) {
          line += 1;
        }
        field += char;
      }
      continue;
    }
    if (char === '"' && field === '') {
      quoted = true;
    } else if (char === delimiter) {
      endField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[index + 1] === '\n') {
        index += 1;
      }
      endRecord();
      line += 1;
      recordLine = line;
    } else {
      field += char;
    }
  }
  if (quoted) {
    return { ok: false, reason: 'unterminated_quote', line: recordLine };
  }
  if (field !== '' || cells.length > 0) {
    endRecord();
  }
  return { ok: true, records };
}

/**
 * Cells a spreadsheet would execute as a formula. Upstream titles are written by third
 * parties, so an exported cell starting with `=`, `+`, `-`, `@`, a tab or a carriage return
 * is neutered with a leading apostrophe (OWASP CSV injection guidance).
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export type CsvCell = string | number | null;

function escapeCell(value: CsvCell, delimiter: CsvDelimiter): string {
  if (value === null) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  const needsQuotes = safe.includes(delimiter) || /["\r\n]/.test(safe) || safe !== safe.trim();
  return needsQuotes ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One CSV line (without the line break); numbers are written as numbers, null as empty. */
export function formatCsvRow(cells: readonly CsvCell[], delimiter: CsvDelimiter = ','): string {
  return cells.map((cell) => escapeCell(cell, delimiter)).join(delimiter);
}

/** A whole file: BOM, CRLF line breaks (RFC 4180) and a final line break. */
export function formatCsv(rows: readonly (readonly CsvCell[])[], delimiter: CsvDelimiter): string {
  return `${CSV_BOM}${rows.map((row) => formatCsvRow(row, delimiter)).join('\r\n')}\r\n`;
}
