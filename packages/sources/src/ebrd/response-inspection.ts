import { UpstreamHttpError, UpstreamParseError } from '../errors.js';
import { parseHtml, textOf } from '../html/dom.js';
import type { HttpResponse } from '../http/http-types.js';
import { collapseWhitespace } from '../shared/text.js';
import { isEbrdNoticePage, parseEbrdDetail } from './detail-parser.js';
import { outlineEceppPage, type EceppPageOutline } from './opportunity-outline.js';
import { accessOpportunityUrl, eceppLocation, exerciseUrl } from './opportunity-page.js';
import type { EbrdOpportunityOutline } from './opportunity-types.js';

/** The Response Manager and the three steps of an exercise the account already accessed. */
const PATHS = {
  responses: '/delta/suppliers/select/addToList.html',
  steps: [
    '/delta/select/questionnaireResponse.html',
    '/delta/suppliers/select/suppRespStatus.html',
    '/delta/suppliers/select/submitListResponse.html',
  ],
} as const;

export interface EceppResponseExercise {
  readonly exerciseId: string;
  readonly name: string;
}

/** A step page the portal would not serve, with why. */
export interface EceppStepFailure {
  readonly url: string;
  readonly error: string;
}

export interface EceppExerciseSteps extends EceppResponseExercise {
  readonly steps: readonly (EceppPageOutline | EceppStepFailure)[];
}

/** A signed-in portal session that can read one page by GET. */
export interface EceppPageReader {
  readPage(url: string, signal?: AbortSignal): Promise<HttpResponse>;
}

/** The exercises listed on the account's Response Manager: the ones it has accessed. */
export function responseExercises(html: string, pageUrl: string): EceppResponseExercise[] {
  const { $ } = parseHtml(html);
  const found = new Map<string, string>();
  for (const link of $('a[href*="questionnaireResponse.html"]').toArray()) {
    const id = new URL($(link).attr('href') ?? '', pageUrl).searchParams.get('id');
    const name = collapseWhitespace(textOf(link));
    if (id !== null && /^\d+$/u.test(id) && name !== '' && !found.has(id)) {
      found.set(id, name);
    }
  }
  return [...found].map(([exerciseId, name]) => ({ exerciseId, name }));
}

/**
 * The pages behind a notice's Access Opportunity, each outlined. GET requests
 * only, but opening Access Opportunity itself registers the account's interest.
 */
export async function inspectOpportunity(
  reader: EceppPageReader,
  noticeUrl: string,
  id: string,
  signal?: AbortSignal,
): Promise<EbrdOpportunityOutline> {
  const notice = await reader.readPage(noticeUrl, signal);
  const detail = parseEbrdDetail(notice.text);
  if (!isEbrdNoticePage(detail)) {
    throw new UpstreamParseError('ebrd', 'notice', 'response is not a named notice');
  }
  const access = await reader.readPage(accessOpportunityUrl(notice.text, notice.url), signal);
  const pages = [outlineEceppPage(access.text, access.url)];
  if (new URL(access.url).pathname !== '/delta/select/questionnaireResponse.html') {
    let exercise: string | null = null;
    try {
      exercise = exerciseUrl(access.text, detail, access.url);
    } catch (caught) {
      if (!(caught instanceof UpstreamParseError)) throw caught;
    }
    if (exercise !== null) {
      const page = await reader.readPage(exercise, signal);
      pages.push(outlineEceppPage(page.text, page.url));
    }
  }
  return { displayNoticeId: id, exerciseName: detail.exerciseName, pages };
}

/** The exercises on the account's Response Manager, the ones it has already accessed. */
export async function listResponseExercises(
  reader: EceppPageReader,
  origin: string,
  signal?: AbortSignal,
): Promise<EceppResponseExercise[]> {
  const list = await reader.readPage(new URL(PATHS.responses, origin).href, signal);
  return responseExercises(list.text, list.url);
}

/**
 * One exercise the account already accessed, outlined step by step. It reads
 * the exercise pages directly by GET: going through Access Opportunity again
 * would register interest in the tender, and nothing here is ever submitted.
 */
export async function inspectExercise(
  reader: EceppPageReader,
  origin: string,
  exercise: EceppResponseExercise,
  signal?: AbortSignal,
): Promise<EceppExerciseSteps> {
  const steps: (EceppPageOutline | EceppStepFailure)[] = [];
  for (const path of PATHS.steps) {
    const url = new URL(path, origin);
    url.searchParams.set('id', exercise.exerciseId);
    steps.push(await outlineStep(reader, url.href, signal));
  }
  return { ...exercise, steps };
}

/**
 * A page the portal itself refuses (an HTTP error, an unexpected page) is
 * recorded on its step. A failed connection, a block or a rate limit is thrown,
 * so the caller can retry the exercise over another connection.
 */
async function outlineStep(
  reader: EceppPageReader,
  url: string,
  signal?: AbortSignal,
): Promise<EceppPageOutline | EceppStepFailure> {
  try {
    const page = await reader.readPage(url, signal);
    return outlineEceppPage(page.text, page.url);
  } catch (caught) {
    signal?.throwIfAborted();
    if (caught instanceof UpstreamHttpError && ![403, 429].includes(caught.status)) {
      return { url: eceppLocation(url), error: `HTTP ${String(caught.status)}` };
    }
    if (caught instanceof UpstreamParseError) {
      return { url: eceppLocation(url), error: caught.message };
    }
    throw caught;
  }
}
