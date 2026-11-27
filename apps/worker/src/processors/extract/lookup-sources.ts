import type { JsonValue, LookupSourceKind } from '@pintell/contracts';
import { z } from 'zod';

import { first, isRecord, line } from './lookup-profile.js';
import type { PeopleDataResult } from './people-data.js';

/**
 * What a lookup can tell about a found fact without asking anyone: whose page
 * a web-search result is, by its address alone, and whether a work address
 * sits on the present employer's own domain. Neither confirms a fact; each
 * says how much a reader may lean on it.
 */

type Standing = Extract<LookupSourceKind, 'funder' | 'client' | 'consultant'>;

/**
 * Banks and donors whose projects the directory's experts work on. A page on
 * one of their own sites speaks for the project; a news site repeats it.
 */
const FUNDER_HOSTS = [
  'worldbank.org',
  'ebrd.com',
  'adb.org',
  'aiib.org',
  'eib.org',
  'isdb.org',
  'afdb.org',
  'iadb.org',
  'europa.eu',
  'kfw.de',
  'afd.fr',
  'jica.go.jp',
  'undp.org',
  'ifad.org',
  'opecfund.org',
  'ndb.int',
  'coebank.org',
  'nefco.int',
];

/** A government's own address: `gov.md`, `midr.gov.md`, `gouv.fr`, `gob.mx`, `go.jp`, `.gov`. */
const GOVERNMENT_HOST = /(?:^|\.)(?:gov|gouv|gob|govt|go)(?:\.[a-z]{2})?$/u;
const DOMAIN = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/u;

function hostOf(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  return new URL(url).hostname.toLowerCase().replace(/^www\./u, '');
}

/** Whether `host` is `domain` itself or a name under it. */
function under(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Whose page a search result is, where its address alone says so: a funder's
 * own site, the present employer's, or a government's (the authority works
 * are done for). Null for everything else, the press included: what kind of
 * page it is the reading then has to judge.
 */
export function standingOf(url: string, employerDomain: string | null): Standing | null {
  const host = hostOf(url);
  if (host === null) {
    return null;
  }
  if (FUNDER_HOSTS.some((domain) => under(host, domain))) {
    return 'funder';
  }
  if (employerDomain !== null && under(host, employerDomain)) {
    return 'consultant';
  }
  return GOVERNMENT_HOST.test(host) ? 'client' : null;
}

/**
 * The company page of the present position, as the profile links it. A
 * company is looked up by this address only: a name alone finds namesakes,
 * and a namesake's domain would call a right address wrong.
 */
export function employerProfileUrl(raw: JsonValue): string | null {
  if (!isRecord(raw)) {
    return null;
  }
  const listed = first(raw, ['experiences', 'experience', 'positions', 'position']);
  // A profile lists the present position first.
  const latest = Array.isArray(listed) ? listed.find(isRecord) : undefined;
  const company = latest !== undefined && isRecord(latest.company) ? latest.company : {};
  const current = isRecord(raw.currentPosition) ? raw.currentPosition : {};
  const linked = [
    first(raw, ['companyLinkedinUrl', 'company_linkedin_url']),
    current.url,
    first(company, ['url', 'linkedinUrl', 'linkedin_url']),
    latest === undefined ? null : first(latest, ['companyLinkedinUrl', 'company_linkedin_url']),
  ].find((value) => typeof value === 'string' && /linkedin\.com\/company\//iu.test(value));
  return typeof linked === 'string' ? linked : null;
}

/** The domain a company lookup answered with, bare and lower-case; null for a miss. */
export function companyDomain(result: PeopleDataResult): string | null {
  if (!result.ok) {
    return null;
  }
  const stated = line(result.output.domain) ?? line(result.output.website);
  if (stated === null) {
    return null;
  }
  const bare = (hostOf(stated) ?? hostOf(`https://${stated}`) ?? '').replace(/\.$/u, '');
  return DOMAIN.test(bare) ? bare : null;
}

/** Whether an address is on `domain` or a name under it. */
export function onDomain(address: string, domain: string): boolean {
  return under(address.slice(address.lastIndexOf('@') + 1).toLowerCase(), domain);
}

/** A page's publication day as `YYYY-MM-DD`, where the search states one. */
function publishedOn(value: JsonValue | undefined): string | null {
  const day = typeof value === 'string' ? /^\d{4}-\d{2}-\d{2}/u.exec(value.trim()) : null;
  return day === null ? null : day[0];
}

/** The pages of a web-search answer, each with the passages the search returned. */
export function searchResults(
  result: PeopleDataResult,
  employerDomain: string | null,
): {
  title: string;
  url: string;
  text: string;
  published: string | null;
  standing: Standing | null;
}[] {
  if (!result.ok || !Array.isArray(result.output.results)) {
    return [];
  }
  return result.output.results.filter(isRecord).flatMap((row) => {
    const url = z
      .url({ protocol: /^https?$/u })
      .max(2048)
      .safeParse(row.url);
    const passages = first(row, ['highlights', 'content', 'snippet', 'description', 'text']);
    const said = Array.isArray(passages)
      ? passages.filter((part) => typeof part === 'string').join('\n')
      : typeof passages === 'string'
        ? passages
        : '';
    return url.success && said.trim() !== ''
      ? [
          {
            title: line(row.title, 300) ?? url.data,
            url: url.data,
            text: said,
            published: publishedOn(
              first(row, ['publishedDate', 'published_date', 'published', 'date']),
            ),
            standing: standingOf(url.data, employerDomain),
          },
        ]
      : [];
  });
}
