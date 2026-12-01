import { UpstreamParseError } from '../errors.js';
import { parseHtml, textOf } from '../html/dom.js';
import type { HttpResponse } from '../http/http-types.js';
import { collapseWhitespace } from '../shared/text.js';
import { accessOpportunityUrl, eceppUrl } from './opportunity-page.js';
import { diagnosePage, EceppPageError } from './page-diagnosis.js';
import type { EceppPageReader } from './response-inspection.js';

/**
 * A session that can insist on a signed-in page (`EbrdHttpSession.readSignedIn`).
 * ECEPP answers a session it has dropped with a public page rather than a login
 * form; read as the Response Manager, that page has no rows, and every notice
 * would look unaccessed (2026-12-01: an hour-old session made a run open eighteen
 * exercises again, and miss ten of them).
 */
export interface EceppSignedInReader extends EceppPageReader {
  readSignedIn(
    url: string,
    request: 'responses' | 'exercise',
    accept: (page: HttpResponse) => boolean,
    signal?: AbortSignal,
  ): Promise<HttpResponse>;
}

/** An exercise the account has already accessed, as its Response Manager lists it. */
export interface EceppAccessedExercise {
  /** The ECEPP ID a notice page prints, which ties the row to its notice. */
  readonly eceppId: string;
  readonly exerciseId: string;
  readonly name: string;
}

/** One file a section of an exercise offers. */
export interface EceppSectionFile {
  readonly fileName: string;
  /** The signed-in GET that serves the file. */
  readonly url: string;
  /** The question the file sits under, e.g. `4.1.1 Eligibility and Qualification Requirements`. */
  readonly question: string;
  /** `questionId:docIndex`, stable while the buyer keeps the file in place. */
  readonly fileId: string;
}

/** One entry of Step 1's section menu: `4. Eligibility and Qualification Criteria` is page 3. */
export interface EceppSectionLink {
  readonly pageId: number;
  readonly label: string;
}

export interface EceppSection extends EceppSectionLink {
  readonly files: readonly EceppSectionFile[];
}

const RESPONSE_MANAGER = '/delta/suppliers/select/addToList.html';
const QUESTIONNAIRE = '/delta/select/questionnaireResponse.html';
const SIGNED_OUT_KINDS: ReadonlySet<string> = new Set(['signed-out', 'login-form', 'mfa', 'cas']);

/** The Response Manager itself: its table of responses, rows or none. */
export function isResponseManager(page: HttpResponse): boolean {
  return parseHtml(page.text).$('table#responses').length > 0;
}

/** An exercise's page as a signed-in session is served it, not a signed-out or login page. */
export function isSignedInExercisePage(page: HttpResponse): boolean {
  return (
    new URL(page.url).pathname === QUESTIONNAIRE && !SIGNED_OUT_KINDS.has(diagnosePage(page).kind)
  );
}
const SUBMIT_FORM = /submitForm\(\s*(\d+)\s*,/u;
const SECTION_LABEL = /^\d+\.\s+\S/u;
/** An ECEPP ID; the table's 12-digit deadline sort key is not one. */
const ECEPP_ID = /^\d{6,10}$/u;

export function parseAccessedExercises(html: string, pageUrl: string): EceppAccessedExercise[] {
  const { $ } = parseHtml(html);
  const found = new Map<string, EceppAccessedExercise>();
  for (const row of $('tr').toArray()) {
    const link = $(row).find(`a[href*="${QUESTIONNAIRE}"]`).first();
    const node = link.get(0);
    if (node === undefined) continue;
    const exerciseId = new URL(link.attr('href') ?? '', pageUrl).searchParams.get('id');
    const eceppId = $(row)
      .children('td')
      .toArray()
      .map((cell) => collapseWhitespace(textOf(cell)))
      .find((text) => ECEPP_ID.test(text));
    if (exerciseId === null || !/^\d+$/u.test(exerciseId) || eceppId === undefined) continue;
    if (!found.has(eceppId)) {
      found.set(eceppId, { eceppId, exerciseId, name: collapseWhitespace(textOf(node)) });
    }
  }
  return [...found.values()];
}

/** Step 1's section menu; the active entry is the page the HTML was read from. */
export function parseSectionMenu(html: string, currentPageId: number): EceppSectionLink[] {
  const { $ } = parseHtml(html);
  const sections = new Map<number, string>();
  for (const item of $('li').toArray()) {
    const anchors = $(item).find('a[href*="submitForm("]');
    const label = collapseWhitespace(textOf(item));
    if (anchors.length > 1 || label.length > 120 || !SECTION_LABEL.test(label)) continue;
    const pageId = SUBMIT_FORM.exec(anchors.attr('href') ?? '')?.[1];
    if (pageId !== undefined) {
      sections.set(Number(pageId), label);
    } else if ($(item).hasClass('sections-active')) {
      sections.set(currentPageId, label);
    }
  }
  return [...sections]
    .sort(([left], [right]) => left - right)
    .map(([pageId, label]) => ({ pageId, label }));
}

export function parseSectionFiles(html: string, pageUrl: string): EceppSectionFile[] {
  const { $ } = parseHtml(html);
  const files = new Map<string, EceppSectionFile>();
  for (const node of $('a[href*="downloadDocument.html"]').toArray()) {
    const url = new URL($(node).attr('href') ?? '', pageUrl);
    const questionId = url.searchParams.get('questionId');
    const docIndex = url.searchParams.get('docIndex');
    // "Download All Documents" names no single question: it is not a file of its own.
    if (questionId === null || docIndex === null) continue;
    const titled = $(node).find('[title]').attr('title') ?? $(node).attr('title');
    const fileId = `${questionId}:${docIndex}`;
    files.set(fileId, {
      fileName: collapseWhitespace(titled ?? textOf(node)),
      url: eceppUrl(url.href, pageUrl),
      question: collapseWhitespace($(node).closest('fieldset').find('legend').first().text()),
      fileId,
    });
  }
  return [...files.values()];
}

/** The supplier list the exercise's section pages are addressed with. */
export function sectionListId(html: string): string | null {
  return /[?&](?:supplierListId|listId)=(\d+)/u.exec(html)?.[1] ?? null;
}

/**
 * Opens a notice's Access Opportunity, which adds its exercise to the account's
 * Response Manager and so registers the account's interest with the buyer, and
 * returns that exercise. Null for a notice that offers no exercise to access.
 */
export async function accessNoticeExercise(
  reader: EceppSignedInReader,
  noticeUrl: string,
  eceppId: string,
  signal?: AbortSignal,
): Promise<EceppAccessedExercise | null> {
  const notice = await reader.readPage(noticeUrl, signal);
  let access: string;
  try {
    access = accessOpportunityUrl(notice.text, notice.url);
  } catch (caught) {
    if (caught instanceof UpstreamParseError) return null;
    throw caught;
  }
  const landing = await reader.readPage(access, signal);
  if (SIGNED_OUT_KINDS.has(diagnosePage(landing).kind)) {
    // Nothing was opened: a failure of the session, tried again on the next run.
    throw new EceppPageError(
      'exercise',
      'Access Opportunity answered signed out',
      diagnosePage(landing),
    );
  }
  const direct = new URL(landing.url);
  const directId = direct.searchParams.get('id');
  if (direct.pathname === QUESTIONNAIRE && directId !== null) {
    return { eceppId, exerciseId: directId, name: '' };
  }
  const listed = (page: { text: string; url: string }): EceppAccessedExercise | undefined =>
    parseAccessedExercises(page.text, page.url).find((exercise) => exercise.eceppId === eceppId);
  const landed = listed(landing);
  if (landed !== undefined) return landed;
  const manager = await reader.readSignedIn(
    new URL(RESPONSE_MANAGER, noticeUrl).href,
    'responses',
    isResponseManager,
    signal,
  );
  return listed(manager) ?? null;
}

export async function readAccessedExercises(
  reader: EceppSignedInReader,
  origin: string,
  signal?: AbortSignal,
): Promise<EceppAccessedExercise[]> {
  const page = await reader.readSignedIn(
    new URL(RESPONSE_MANAGER, origin).href,
    'responses',
    isResponseManager,
    signal,
  );
  return parseAccessedExercises(page.text, page.url);
}

/**
 * Every section of an accessed exercise's Step 1 with the files it offers. Each
 * section page is its own GET (`pageId`), so nothing is saved or submitted.
 */
export async function readExerciseSections(
  reader: EceppSignedInReader,
  origin: string,
  exerciseId: string,
  signal?: AbortSignal,
): Promise<EceppSection[]> {
  const url = new URL(QUESTIONNAIRE, origin);
  url.searchParams.set('id', exerciseId);
  const first = await reader.readSignedIn(url.href, 'exercise', isSignedInExercisePage, signal);
  const listId = sectionListId(first.text);
  const sections: EceppSection[] = [];
  for (const link of parseSectionMenu(first.text, 0)) {
    if (link.pageId !== 0 && listId === null) continue;
    let page = first;
    if (link.pageId !== 0) {
      const section = new URL(url.href);
      section.searchParams.set('pageId', String(link.pageId));
      section.searchParams.set('listId', listId ?? '');
      section.searchParams.set('mode', 'Edit');
      page = await reader.readSignedIn(section.href, 'exercise', isSignedInExercisePage, signal);
    }
    sections.push({ ...link, files: parseSectionFiles(page.text, page.url) });
  }
  return sections;
}
