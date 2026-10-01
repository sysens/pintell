import { UpstreamParseError } from '../errors.js';
import { parseHtml, textOf } from '../html/dom.js';
import type { EbrdDetail } from './detail-parser.js';

/** Logs keep public ids, while CSRF/session tokens in portal URLs stay private. */
export function eceppLocation(value: string): string {
  const url = new URL(value);
  const safe = new URL(url.pathname, url.origin);
  for (const key of ['id', 'displayNoticeId', 'noticeId', 'activityId']) {
    const id = url.searchParams.get(key);
    if (id !== null && /^\d+$/u.test(id)) {
      safe.searchParams.set(key, id);
    }
  }
  return safe.href;
}

export function eceppUrl(href: string, base: string): string {
  const url = new URL(href, base);
  const origin = new URL(base);
  if (
    url.origin !== origin.origin ||
    url.protocol !== 'https:' ||
    url.username !== '' ||
    url.password !== ''
  ) {
    throw new UpstreamParseError('ebrd', 'opportunity', 'unsafe portal destination');
  }
  return url.href;
}

export function accessOpportunityUrl(html: string, noticeUrl: string): string {
  const { $ } = parseHtml(html);
  const links = $('a[href]')
    .toArray()
    .filter((link) => /^access\s+opportunity$/iu.test(textOf(link)));
  const destinations = new Set(
    links.map((link) => eceppUrl($(link).attr('href') ?? '', noticeUrl)),
  );
  if (destinations.size !== 1) {
    throw new UpstreamParseError(
      'ebrd',
      'opportunity',
      'missing or ambiguous Access Opportunity link',
    );
  }
  const destination = [...destinations][0];
  if (destination === undefined) {
    throw new UpstreamParseError('ebrd', 'opportunity', 'missing Access Opportunity link');
  }
  return destination;
}

const normalize = (text: string): string =>
  text.replace(/\s+/gu, ' ').trim().toLocaleLowerCase('en');

/** Match whole cells or link labels; substring matches can open another tender. */
export function opportunityRowIndex(html: string, detail: EbrdDetail): number {
  const { $ } = parseHtml(html);
  const rows = $('table tr').toArray();
  const named: number[] = [];
  const identified: number[] = [];
  rows.forEach((row, index) => {
    const cells = $(row)
      .find('td, a')
      .toArray()
      .map((cell) => normalize(textOf(cell)));
    const matchesName = cells.includes(normalize(detail.exerciseName));
    const matchesId = detail.eceppId !== '' && cells.includes(normalize(detail.eceppId));
    if (matchesId) {
      identified.push(index);
    }
    if (matchesName) {
      named.push(index);
    }
  });
  const candidates = identified.length > 0 ? identified : named;
  if (candidates.length !== 1 || candidates[0] === undefined) {
    throw new UpstreamParseError(
      'ebrd',
      'opportunity table',
      'missing or ambiguous matching exercise',
    );
  }
  return candidates[0];
}

export function exerciseUrl(html: string, detail: EbrdDetail, pageUrl: string): string {
  const { $ } = parseHtml(html);
  const row = $('table tr').eq(opportunityRowIndex(html, detail));
  const links = row.find('a[href]').toArray();
  const named = links.filter((link) => normalize(textOf(link)) === normalize(detail.exerciseName));
  const actions = links.filter((link) =>
    /^(view|access|open)(\s+(opportunity|exercise))?$/iu.test(textOf(link).trim()),
  );
  const candidates = named.length > 0 ? named : actions.length > 0 ? actions : links;
  if (candidates.length !== 1 || candidates[0] === undefined) {
    throw new UpstreamParseError('ebrd', 'opportunity table', 'missing or ambiguous exercise link');
  }
  return eceppUrl($(candidates[0]).attr('href') ?? '', pageUrl);
}
