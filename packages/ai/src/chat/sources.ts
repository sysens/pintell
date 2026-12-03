import type { ChunkSourceType, RecordSection } from '@pintell/contracts';

import { compressPassage, PASSAGE_MAX_CHARS } from './compress.js';
import { type NoticeBrief, renderNoticeBrief } from './notice-brief.js';

/** One retrieved passage, as search returned it. */
export interface ChatPassage {
  /** Stable chunk id, for the citation dock. */
  id: string;
  noticeId: string | null;
  title: string;
  content: string;
  sourceType: ChunkSourceType;
  /** Whether the tender takes bids now; null when unknown. Stated per source, never inferred. */
  tenderOpen: boolean | null;
}

/**
 * A fact from our own tables, offered as a citable source. Retrieval cannot
 * answer "show me today's open tenders" — that is a question about rows — and
 * the legacy uncitable context block made the model cite whichever passage was
 * nearest instead. The citation is the row.
 */
export interface ChatRecord {
  id: string;
  noticeId: string | null;
  title: string;
  content: string;
  /** The part of the tender page the record speaks for, where its citation leads; absent for the page. */
  section?: RecordSection;
}

export type ChatSource = ({ kind: 'passage' } & ChatPassage) | ({ kind: 'record' } & ChatRecord);

/**
 * Passages first, then records, so indices are stable across both kinds and
 * checked by the same range test. Records come after selection and reranking:
 * a row was not retrieved by similarity, and a relevance model must not be able
 * to discard the only source that can answer "what is open right now".
 */
export function assembleSources(
  passages: readonly ChatPassage[],
  records: readonly ChatRecord[],
): ChatSource[] {
  return [
    ...passages.map((passage): ChatSource => ({ kind: 'passage', ...passage })),
    ...records.map((record): ChatSource => ({ kind: 'record', ...record })),
  ];
}

/**
 * The numbered sources as the model reads them. The index is the citation
 * token, printed exactly as the schema expects it back. Open or closed is
 * stated per source, and records are labelled as records so the model can
 * weigh a row of ours differently from a borrower's paragraph.
 */
export function renderSources(
  sources: readonly ChatSource[],
  maxChars = PASSAGE_MAX_CHARS,
): string {
  const blocks = sources.map((source, index) => {
    const where = source.noticeId ?? 'the tender database';
    const state =
      source.kind === 'passage' && source.tenderOpen !== null
        ? source.tenderOpen
          ? ' — OPEN for bids'
          : ' — CLOSED, archive'
        : '';
    const label = source.title === '' ? where : source.title;
    const content =
      source.kind === 'record'
        ? source.content.trim()
        : compressPassage(source.content, { maxChars, title: source.title });
    return `[${String(index)}] (${source.kind} — ${where}${state} — ${label})\n${defuse(content)}`;
  });
  return `<sources>\n${blocks.join('\n\n')}\n</sources>`;
}

/** A passage must not be able to close the data block and pose as the request. */
function defuse(text: string): string {
  return text.replace(/<\/?sources\s*>/giu, (tag) => tag.replace(/sources/iu, 'sources-text'));
}

/** Open tenders listed in the record: enough that "what is open now" has an answer. */
export const OPEN_TENDER_SAMPLE = 8;

export interface OpenTenderRow {
  noticeId: string;
  title: string;
  country: string;
  /** Display form of the resolved deadline, as the caller formats it. */
  deadline: string;
}

/** Where the open-tenders count was taken, so a reply never presents a regional count as the whole. */
export interface OpenTendersScope {
  /** The focus countries the count covers. */
  countries: readonly string[];
  /** The same count over every country; null when it could not be taken. */
  worldwideTotal: number | null;
}

function scopeSentence(total: number, scope: OpenTendersScope | null): string {
  if (scope === null) {
    return `${String(total)} tenders are open for bids.`;
  }
  const region = `${String(total)} tenders are open for bids in Pintell's focus region (${scope.countries.join(', ')}), the countries the tender list shows first.`;
  return scope.worldwideTotal === null
    ? region
    : `${region} Across every country, ${String(scope.worldwideTotal)} tenders are open.`;
}

/**
 * "N tenders are open" plus the soonest closing, from the same predicates the
 * public feed uses (the caller's query), so a count in a reply cannot drift from
 * the list. The count says which countries it covers: a regional 80 beside the
 * sign-in page's worldwide 818 read as a contradiction. Null when nothing is
 * open — no record rather than a broken one.
 */
export function openTendersRecord(
  total: number,
  soonest: readonly OpenTenderRow[],
  searchPath = '/search',
  scope: OpenTendersScope | null = null,
): ChatRecord | null {
  if (total <= 0) {
    return null;
  }
  const rows = soonest.slice(0, OPEN_TENDER_SAMPLE);
  const listed = rows
    .map(
      (row) =>
        `- ${row.noticeId}: ${row.title.slice(0, 90)} (${row.country}, deadline ${row.deadline})`,
    )
    .join('\n');
  return {
    id: 'record:open-tenders',
    noticeId: null,
    title: 'Tenders open for bids right now',
    content: `${scopeSentence(total, scope)} The ${String(rows.length)} closing soonest:\n${listed}\nA full, filterable list is on the site's search page (${searchPath}).`,
  };
}

export interface CurrentNotice {
  noticeId: string;
  title: string;
  /** Every country the notice covers, the primary one first; empty when none is stated. */
  countries: readonly string[];
  noticeType: string;
  deadline: string | null;
  open: boolean;
  /** What the bank's form says the tender asks for; null when it says none of it. */
  brief: NoticeBrief | null;
}

/**
 * The tender the reader has open, so "when does it close?" and "what
 * experience is needed?" have a citable answer. Every country is named: a
 * regional notice lists them all (ADB-CSRN-120809), and naming one would
 * tell the reader the others are out.
 */
export function currentNoticeRecord(notice: CurrentNotice): ChatRecord {
  const countries = notice.countries.length === 0 ? 'not stated' : notice.countries.join(', ');
  const label = notice.countries.length > 1 ? 'Countries' : 'Country';
  const facts = `${notice.title}. ${label}: ${countries}. Type: ${notice.noticeType}. Deadline: ${notice.deadline ?? 'not published'}. Still open for bids: ${notice.open ? 'yes' : 'no'}.`;
  return {
    id: `record:${notice.noticeId}`,
    noticeId: notice.noticeId,
    title: 'The tender the reader currently has open',
    content: notice.brief === null ? facts : `${facts}\n${renderNoticeBrief(notice.brief)}`,
  };
}
