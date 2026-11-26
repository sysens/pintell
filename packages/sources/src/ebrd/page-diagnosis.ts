import { UpstreamParseError } from '../errors.js';
import { parseHtml, type HtmlDocument } from '../html/dom.js';
import type { HttpResponse } from '../http/http-types.js';
import { collapseWhitespace } from '../shared/text.js';
import { hasLoginForm, hasMfaForm, portalLoginUrl } from './http-login.js';
import { isEbrdListingPage } from './listing-parser.js';
import { eceppLocation } from './opportunity-page.js';
import type { EbrdSessionEvent } from './opportunity-types.js';

/** What kind of page ECEPP answered with, as far as the session is concerned. */
export type EceppPageKind = 'listing' | 'login-form' | 'mfa' | 'cas' | 'signed-out' | 'other';

/**
 * What the portal answered, fit for logs and the console: the page's kind,
 * address without session tokens, status and title. Never its body, a
 * cookie, a form value or an e-mail address.
 */
export interface EceppPageDiagnosis {
  readonly kind: EceppPageKind;
  readonly url: string;
  readonly status: number;
  readonly title: string;
}

const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/giu;
const TITLE_LIMIT = 120;

function signedOut(page: HttpResponse): boolean {
  try {
    return portalLoginUrl(page.text, page.url) !== null;
  } catch {
    // An ambiguous or foreign login link still means the session is not signed in.
    return true;
  }
}

function pageKind(page: HttpResponse, document: HtmlDocument): EceppPageKind {
  if (hasLoginForm(page.text)) return 'login-form';
  if (hasMfaForm(page.text)) return 'mfa';
  if (new URL(page.url).pathname.startsWith('/cas/')) return 'cas';
  if (isEbrdListingPage(document)) return 'listing';
  return signedOut(page) ? 'signed-out' : 'other';
}

export function diagnosePage(page: HttpResponse): EceppPageDiagnosis {
  const document = parseHtml(page.text);
  const { $ } = document;
  const heading = $('title').first().text() || $('h1, h2').first().text();
  return {
    kind: pageKind(page, document),
    url: eceppLocation(page.url),
    status: page.status,
    title: collapseWhitespace(heading).replace(EMAIL, '<email>').slice(0, TITLE_LIMIT),
  };
}

export function describePage(page: EceppPageDiagnosis): string {
  const title = page.title === '' ? 'untitled' : `"${page.title}"`;
  return `${page.kind} page ${title} at ${page.url} (HTTP ${String(page.status)})`;
}

/** One line for the sync run's notes and the worker log. */
export function describeSessionEvent(event: EbrdSessionEvent): string {
  const outcome =
    event.kind === 'relogin' ? 'signed in again and resumed' : 'discarded the session';
  return `ECEPP ${event.request}: ${outcome} after the portal answered with ${describePage(event.page)}`;
}

/** A session failure that carries what the portal answered, so the run record can show it. */
export class EceppPageError extends UpstreamParseError {
  readonly page: EceppPageDiagnosis;

  constructor(context: string, reason: string, page: EceppPageDiagnosis) {
    super('ebrd', context, `${reason}: ${describePage(page)}`, page.url);
    this.name = 'EceppPageError';
    this.page = page;
  }
}
