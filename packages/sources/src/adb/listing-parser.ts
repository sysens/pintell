import { type HtmlDocument, attr, textChunks, textOf } from '../html/dom.js';
import { collapseWhitespace, firstNonBlank } from '../shared/text.js';
import {
  type FormEvent,
  type LauncherTokens,
  csrnIdFromRowId,
  parseLauncherTokens,
  parseNavBarSubmit,
} from './tokens.js';

/**
 * One row of the CSRN listing. `csrnId` is the stable identity; `tokens` are
 * signed for the page state they were read from and only valid in a detail
 * request against that same state.
 */
export interface CsrnRow {
  readonly csrnId: string;
  readonly title: string;
  /** `https://www.adb.org/projects/<number>/main` — derived from the number, stable across visits. */
  readonly projectUrl: string;
  /** ADB's project number, `54045-001`. */
  readonly projectId: string;
  readonly expertise: string;
  readonly consultantType: string;
  readonly engagementMonths: string;
  readonly published: string;
  /** `15-Sep-2026 11:59 PM`, Manila time. */
  readonly deadline: string;
  readonly tokens: LauncherTokens;
}

/**
 * The row's own content without the per-session tokens — what the listing hash
 * is computed over, so it must hold nothing that differs between two visits.
 * Keys are the legacy mirror's, so hashes it stored keep matching.
 */
export function csrnListingValues(row: CsrnRow): Record<string, string> {
  return {
    csrn_id: row.csrnId,
    title: row.title,
    project_url: row.projectUrl,
    project_id: row.projectId,
    expertise: row.expertise,
    consultant_type: row.consultantType,
    engagement_months: row.engagementMonths,
    published: row.published,
    deadline: row.deadline,
  };
}

const PROJECT_ID = /\/projects\/(\d{4,6}-\d{3})(?:\/|$)/u;

/** Rows of the results table, plus how many had an unreadable id and were dropped. */
export function parseListingRows(page: HtmlDocument): { rows: CsrnRow[]; dropped: number } {
  const { $ } = page;
  const rows: CsrnRow[] = [];
  let dropped = 0;
  for (const link of $('a[id^="atResults:mstProject:"]').toArray()) {
    const index = (attr($, link, 'id') ?? '').split(':').at(-1) ?? '';
    const tokens = parseLauncherTokens(
      attr($, page.byId(`atResults:imgCsrn:${index}`), 'onclick') ?? '',
    );
    const csrnId = csrnIdFromRowId(tokens.rowId);
    if (csrnId === null) {
      dropped += 1;
      continue;
    }
    const projectUrl = attr($, link, 'href') ?? '';
    const cell = (column: string): string => textOf(page.byId(`atResults:${column}:${index}`));
    rows.push({
      csrnId,
      // The `title` attribute holds the untruncated string; the link body may be shortened.
      title: collapseWhitespace(firstNonBlank(attr($, link, 'title'), textOf(link))),
      projectUrl,
      projectId: PROJECT_ID.exec(projectUrl)?.[1] ?? '',
      expertise: cell('mstExpertise2'),
      consultantType: cell('mcConsType'),
      engagementMonths: cell('mstDuration1'),
      published: cell('mstPublished'),
      deadline: cell('mstDeadline'),
      tokens,
    });
  }
  return { rows, dropped };
}

const NEXT_LINK_TITLE = /^Next\s+\d+/u;

/** The signed postback behind "Next 25", or null on the last page. */
export function nextPageEvent(page: HtmlDocument): FormEvent | null {
  const { $ } = page;
  for (const link of $('a[title]').toArray()) {
    if (!NEXT_LINK_TITLE.test(attr($, link, 'title') ?? '')) {
      continue;
    }
    const event = parseNavBarSubmit(attr($, link, 'onclick') ?? '');
    if (event !== null) {
      return event;
    }
  }
  return null;
}

const RESULTS_RANGE = /\d+\s*-\s*\d+\s+of\s+(\d+)/gu;

/**
 * How many results a paged listing says it holds (`"26 - 50 of 76"`); null
 * when it shows no range, which is what a single page of results looks like.
 */
export function resultsTotal(page: HtmlDocument): number | null {
  const text = textChunks(page.$.root()[0]).join(' ');
  const totals = [...text.matchAll(RESULTS_RANGE)].map((found) => Number(found[1]));
  return totals.length === 0 ? null : Math.max(...totals);
}
