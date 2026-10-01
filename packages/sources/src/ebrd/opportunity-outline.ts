import { parseHtml, textOf } from '../html/dom.js';
import { collapseWhitespace } from '../shared/text.js';
import { eceppLocation } from './opportunity-page.js';

/** A link on a portal page: its label and its address without session tokens. */
export interface EceppOutlineLink {
  readonly text: string;
  readonly path: string;
}

/**
 * The shape of one page behind Access Opportunity, for an operator to read:
 * the names of its steps, sections and controls, never their contents, a form
 * value, a token or an e-mail address.
 */
export interface EceppPageOutline {
  readonly url: string;
  readonly title: string;
  readonly headings: readonly string[];
  readonly steps: readonly string[];
  readonly sections: readonly string[];
  readonly actions: readonly string[];
  readonly links: readonly EceppOutlineLink[];
}

const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/giu;
const TEXT_LIMIT = 120;
const LIST_LIMIT = 80;

/** Step bars, tab strips and wizard lists as portals commonly mark them up. */
const STEP_SELECTORS = [
  '[role="tab"]',
  '.nav-tabs a',
  '.tabs a',
  '.tab a',
  '.steps li',
  '.step',
  '.wizard li',
  'ol.progress li',
  '.progressbar li',
  '.breadcrumb li',
  'nav li',
].join(', ');

const SECTION_SELECTORS = [
  'legend',
  'caption',
  'fieldset > h3',
  '.panel-title',
  '.panel-heading',
  '.card-header',
  '.section-title',
  '.sectionHeader',
  'th',
].join(', ');

function clean(text: string): string {
  return collapseWhitespace(text).replace(EMAIL, '<email>').slice(0, TEXT_LIMIT);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.filter((value) => value !== ''))].slice(0, LIST_LIMIT);
}

function sameOriginPath(href: string, pageUrl: string): string | null {
  try {
    const url = new URL(href, pageUrl);
    return url.origin === new URL(pageUrl).origin ? eceppLocation(url.href) : null;
  } catch {
    return null;
  }
}

export function outlineEceppPage(html: string, pageUrl: string): EceppPageOutline {
  const { $ } = parseHtml(html);
  const texts = (selector: string): string[] =>
    unique(
      $(selector)
        .toArray()
        .map((node) => clean(textOf(node))),
    );
  const actions = $('button, input[type="submit"], input[type="button"]')
    .toArray()
    .map((node) => clean(textOf(node) || ($(node).attr('value') ?? '')));
  const links = $('a[href]')
    .toArray()
    .flatMap((node) => {
      const path = sameOriginPath($(node).attr('href') ?? '', pageUrl);
      const text = clean(textOf(node));
      return path === null || text === '' ? [] : [{ text, path }];
    });
  const seen = new Set<string>();
  return {
    url: eceppLocation(pageUrl),
    title: clean($('title').first().text()),
    headings: texts('h1, h2, h3, h4'),
    steps: texts(STEP_SELECTORS),
    sections: texts(SECTION_SELECTORS),
    actions: unique(actions),
    links: links
      .filter((link) => {
        const key = `${link.text}\n${link.path}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, LIST_LIMIT),
  };
}
