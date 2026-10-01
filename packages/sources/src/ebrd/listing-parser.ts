import { type DomNode, type HtmlDocument, textOf } from '../html/dom.js';
import { collapseWhitespace } from '../shared/text.js';

/**
 * One row of the ECEPP listing. `closingSort` is the `YYYYMMDDHHMM` key the
 * table sorts on — the machine form of the "UK Time" closing shown to a
 * reader, read instead of re-parsing the display string.
 */
export interface EbrdRow {
  readonly displayId: string;
  readonly title: string;
  readonly noticeType: string;
  readonly exerciseTitle: string;
  readonly published: string;
  readonly publishedSort: string;
  readonly closing: string;
  readonly closingSort: string;
  readonly state: string;
}

/**
 * The row's content for the listing hash: everything that changes while a
 * notice is live (its state, its closing time) and nothing else. Keys are the
 * legacy mirror's, so hashes it stored keep matching.
 */
export function ebrdListingValues(row: EbrdRow): Record<string, string> {
  return {
    display_id: row.displayId,
    title: row.title,
    notice_type: row.noticeType,
    exercise_title: row.exerciseTitle,
    published_sort: row.publishedSort,
    closing_sort: row.closingSort,
    state: row.state,
  };
}

const DISPLAY_ID = /displayNoticeId=(\d+)/u;

function cellText(cell: DomNode | undefined): string {
  return collapseWhitespace(textOf(cell).replaceAll('UK Time', ''));
}

/**
 * The listing's rows, by column position: title (linked), notice type,
 * procurement-exercise title, published, closing, state, then the machine
 * dates the table sorts on. The hidden array column is not read — its fields
 * are comma-joined and split unreliably, and everything needed is either in a
 * named column or on the notice page.
 */
export function parseEbrdListing(page: HtmlDocument): EbrdRow[] {
  const { $ } = page;
  const body = $('table#noticeResultsTable').first().children('tbody').first();
  const rows: EbrdRow[] = [];
  for (const tr of body.children('tr').toArray()) {
    const cells = $(tr).children('td').toArray();
    if (cells.length < 6) {
      continue;
    }
    const link = $(cells[0]).find('a[href*="displayNoticeId="]').first();
    const displayId = DISPLAY_ID.exec(link.attr('href') ?? '')?.[1];
    const linkNode = link.get(0);
    if (displayId === undefined || linkNode === undefined) {
      continue;
    }
    const at = (index: number): string => cellText(cells[index]);
    rows.push({
      displayId,
      title: textOf(linkNode),
      noticeType: at(1),
      exerciseTitle: at(2),
      published: at(3),
      publishedSort: at(7),
      closing: at(4),
      closingSort: at(8),
      state: at(5),
    });
  }
  return rows;
}

/**
 * Whether the page carries the notice table at all. A maintenance or block
 * page answers 200 without it, and reading that as "no open notices" would
 * report a healthy run over an empty listing.
 */
export function isEbrdListingPage(page: HtmlDocument): boolean {
  return page.byId('noticeResultsTable') !== undefined;
}
