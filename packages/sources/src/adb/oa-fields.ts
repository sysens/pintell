import { type DomNode, type HtmlDocument, linesOf, textOf } from '../html/dom.js';
import { parseCalendarDate } from '../shared/dates.js';
import { endAtWord } from '../shared/text.js';

/*
 * Readers for the ways an OA Framework page renders one value. Every CMS tab
 * uses the same few: a labelled row whose value sits in its last cell, a
 * read-only checkbox or radio drawn as an image, a repeating table indexed in
 * its element ids, and amounts and dates printed for people.
 */

/** Plain text of the element with this id, blank when absent. */
export function idText(page: HtmlDocument, id: string): string {
  return textOf(page.byId(id));
}

/**
 * The value of a labelled row (`<tr id="…__xc_">label | spacer | value</tr>`),
 * line breaks kept: the value cell of a prose field is a `<pre>` whose lines
 * are paragraphs and bullets.
 */
export function rowValue(page: HtmlDocument, rowId: string): string {
  const row = page.byId(rowId);
  if (row === undefined) {
    return '';
  }
  const cell = page.$(row).children('td').last()[0];
  return linesOf(cell).join('\n');
}

/**
 * Whether a read-only checkbox or radio is ticked. OA Framework renders one
 * as an image inside `<table id="<id>__xc_">`, titled "Read only Checkbox
 * Checked" or "… Not Checked" (a radio uses the same words); a checkbox also
 * carries `aria-checked`. Null when the control is not on the page.
 */
export function isTicked(page: HtmlDocument, id: string): boolean | null {
  const container = page.byId(`${id}__xc_`);
  if (container === undefined) {
    return null;
  }
  const image = page.$(container).find('img[title*="Checkbox"], img[aria-checked]').first();
  if (image.length === 0) {
    return null;
  }
  const checked = image.attr('aria-checked');
  if (checked !== undefined) {
    return checked === 'true';
  }
  return !/not checked/iu.test(image.attr('title') ?? '');
}

/** Rows of an indexed table (`prefix:0`, `prefix:1`, …), read until the first missing index. */
export function indexedRows<Row>(
  page: HtmlDocument,
  idPrefix: string,
  limit: number,
  read: (index: number) => Row,
): Row[] {
  const rows: Row[] = [];
  for (
    let index = 0;
    index < limit && page.byId(`${idPrefix}:${index}`) !== undefined;
    index += 1
  ) {
    rows.push(read(index));
  }
  return rows;
}

/**
 * Elements whose id starts with `prefix` and ends in a row suffix the page
 * mints per record (`execAgencyContactPerson1_0__123556271`), in page order.
 */
export function idsStartingWith(page: HtmlDocument, prefix: string): DomNode[] {
  return page.ids
    .filter((id) => id.startsWith(prefix) && !id.endsWith('__xc_'))
    .flatMap((id) => page.byId(id) ?? []);
}

/**
 * CMS columns that cut longer text without a mark, as measured on stored
 * notices (2026-09-25): no value is ever longer, and those at the width stop
 * mid-word ("…considering climate resil").
 */
export const CMS_COLUMN_WIDTHS = { deliverable: 100, packageName: 200, keywords: 240 } as const;

/** Whether the CMS cut this value at its column's width. */
export function cutByColumn(value: string, width: number): boolean {
  return Array.from(value.trim()).length >= width;
}

/** A column value, ended at its last whole word with an ellipsis when the CMS cut it. */
export function columnText(value: string, width: number): string {
  const text = value.trim();
  return cutByColumn(text, width) ? endAtWord(text) : text;
}

const AMOUNT = /(\d[\d,]*(?:\.\d+)?)/u;

/** `"USD 130,000"`, `"109,868"`, `"0.95"` → the number; null when there is none. */
export function parseAmount(text: string): number | null {
  const found = AMOUNT.exec(text.replace(/\s/gu, ''))?.[1];
  if (found === undefined) {
    return null;
  }
  const value = Number(found.replace(/,/gu, ''));
  return Number.isFinite(value) ? value : null;
}

const CMS_DATE = /\d{1,2}-[A-Za-z]{3}-\d{4}/u;

/** `"13-Jan-2027 04:00 PM Manila local time"` → `2027-01-13`. */
export function parseCmsDate(text: string): string | null {
  const found = CMS_DATE.exec(text)?.[0];
  return found === undefined ? null : parseCalendarDate(found);
}
