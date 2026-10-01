import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { AdbCmsClient } from './client.js';
import { resolveAdbConfig } from './config.js';
import { COUNTRY_FACET } from './facet.js';

const ORIGIN = 'https://selfservice.adb.org';
const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');
const FACET = fixture('country-facet.html');
const NAV =
  "<a title=\"Next 25\" href=\"#\" onclick=\"_navBarSubmit('DefaultFormName', 'goto','atResults',1,'p2sig', '25sig',null);return false\">Next 25</a>";

/** A results page: the facet panel (always rendered) plus rows, navigation and range text. */
function results(rows: string, extra = ''): string {
  return FACET.replace('<!--ROWS-->', rows).replace('<!--NAV-->', extra);
}

let agent: MockAgent;
let posted: URLSearchParams[];

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  posted = [];
  agent
    .get(ORIGIN)
    .intercept({ path: (path) => path.includes('OAFunc=XXCRS_CSRN_HOME_PAGE') })
    .reply(200, fixture('listing.html'), { headers: { 'set-cookie': 'JSESSIONID=g; Path=/' } });
});

afterEach(async () => {
  await agent.close();
});

function onPost(matches: (fields: URLSearchParams) => boolean, body: string): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: (path) => !path.includes('OAFunc'),
      method: 'POST',
      body: (raw) => matches(new URLSearchParams(raw)),
    })
    .reply((request) => {
      posted.push(new URLSearchParams(typeof request.body === 'string' ? request.body : ''));
      return { statusCode: 200, data: body };
    });
}

const showRegion = (fields: URLSearchParams): boolean =>
  fields.get('event') === 'show' && fields.get('source') === 'hsCountry';
const search = (rowIdx: string) => (fields: URLSearchParams) =>
  fields.get('event') === 'SearchAdvance' && fields.get('evtSrcRowIdx') === rowIdx;
const nextPage = (fields: URLSearchParams): boolean =>
  fields.get('event') === 'goto' && fields.get('value') === 'p2sig';

function cms(): AdbCmsClient {
  return new AdbCmsClient(resolveAdbConfig(), {
    dispatcher: agent,
    sleep: () => Promise.resolve(),
  });
}

describe('AdbCmsClient.assignments (country filter)', () => {
  it('ticks each country alone and files every notice under every country it appears in', async () => {
    onPost(showRegion, results(''));
    onPost(search('0abc'), results(fixture('rows-first.html')));
    onPost(search('40k1'), results(fixture('rows-both.html'), `${NAV}<span>1 - 2 of 3</span>`));
    onPost(nextPage, results(fixture('rows-last.html'), '<span>3 - 3 of 3</span>'));

    const assignments = await cms().assignments(COUNTRY_FACET);

    expect(Object.fromEntries(assignments)).toEqual({
      '120545': ['Regional', 'Uzbekistan'],
      '123835': ['Uzbekistan'],
      '127061': ['Uzbekistan'],
    });
    const regional = posted[1];
    // Only that one box ticked: the page renders the previous search's box ticked,
    // and carrying it over made the counts grow 3, 77, 81 … 212.
    expect(regional?.get('mcbChkCountry_0__32')).toBe('on');
    expect(regional?.has('mcbChkCountry_40__8')).toBe(false);
    expect(posted[3]?.get('mcbChkCountry_40__8')).toBe('on');
  });

  it('refuses a partial map when a walk falls short of the total its results state', async () => {
    onPost(showRegion, results(''));
    onPost(search('0abc'), results(fixture('rows-first.html')));
    onPost(search('40k1'), results(fixture('rows-both.html'), '<span>1 - 2 of 5</span>'));

    const walk = cms().assignments(COUNTRY_FACET);

    await expect(walk).rejects.toBeInstanceOf(UpstreamParseError);
    await expect(walk).rejects.toThrow('Uzbekistan: its results state 5, the walk read 2');
  });

  it('refuses a filter that carries no options', async () => {
    onPost(showRegion, fixture('listing.html'));

    await expect(cms().assignments(COUNTRY_FACET)).rejects.toThrow(
      /the filter carries no options/u,
    );
  });
});
