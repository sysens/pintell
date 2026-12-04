import { utils, write } from 'xlsx';

import type { Sheet } from './sheet';

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * The sheets as an .xlsx file. Every text is written as text, so a cell
 * that starts with "=" (a quoted notice, a firm's name) is never a formula.
 */
export function workbookBytes(sheets: readonly Sheet[]): ArrayBuffer {
  const book = utils.book_new();
  for (const sheet of sheets) {
    // Excel refuses a tab name longer than 31 characters.
    utils.book_append_sheet(
      book,
      utils.aoa_to_sheet(sheet.rows.map((row) => [...row])),
      sheet.name.slice(0, 31),
    );
  }
  return write(book, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer;
}
