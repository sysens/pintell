import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { AdbCmsClient, type ListingPage, type ListingPageResult } from './client.js';
import { resolveAdbConfig } from './config.js';
import type { CsrnRow } from './listing-parser.js';

const ORIGIN = 'https://selfservice.adb.org';
const HOME_PATH = '/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';
const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');

let agent: MockAgent;
let sleeps: number[];

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  sleeps = [];
});

afterEach(async () => {
  await agent.close();
});

function client(): AdbCmsClient {
  return new AdbCmsClient(resolveAdbConfig(), {
    dispatcher: agent,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
  });
}

function serveHome(status = 200, times = 1): void {
  agent
    .get(ORIGIN)
    .intercept({ path: HOME_PATH })
    .reply(status, fixture('listing.html'), {
      headers: { 'set-cookie': 'JSESSIONID=guest1; Path=/; Secure' },
    })
    .times(times);
}

/** A postback the guest session makes: matched on its event fields and the session cookie. */
function servePost(
  matches: (fields: URLSearchParams) => boolean,
  reply: { status: number; body: string },
  times = 1,
): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: (path) => path.startsWith('/OA_HTML/OA.jsp?') && !path.includes('OAFunc'),
      method: 'POST',
      headers: { cookie: 'JSESSIONID=guest1' },
      body: (body) => matches(new URLSearchParams(body)),
    })
    .reply(reply.status, reply.body)
    .times(times);
}

const isDetail = (fields: URLSearchParams): boolean =>
  fields.get('event') === 'view_csrn' && fields.get('CsrnId') === '{!!token0';
const isNextPage = (fields: URLSearchParams): boolean =>
  fields.get('event') === 'goto' &&
  fields.get('value') === '26jWlMBqlN' &&
  fields.get('_FORM') === 'DefaultFormName';

async function firstPage(results: AsyncGenerator<ListingPageResult>): Promise<ListingPage> {
  const first = await results.next();
  if (first.done === true || !first.value.ok) {
    throw new Error('expected a listing page');
  }
  return first.value.page;
}

function firstRow(page: ListingPage): CsrnRow {
  const [row] = page.rows;
  if (row === undefined) {
    throw new Error('expected a row');
  }
  return row;
}

describe('AdbCmsClient listing walk', () => {
  it('opens profiles against a page and then paginates from it, in one guest session', async () => {
    serveHome();
    servePost(isDetail, { status: 200, body: fixture('detail.html') });
    servePost(isNextPage, { status: 200, body: fixture('listing-last.html') });
    const cms = client();

    const walk = cms.iterateListingPages({ maxPages: 20 });
    const page = await firstPage(walk);
    expect(page).toMatchObject({ pageNumber: 1, hasNext: true, dropped: 0 });
    const { record } = await cms.readCsrn(page, firstRow(page), {
      noticeId: 'ADB-CSRN-120545',
      files: null,
    });
    const rest: ListingPageResult[] = [];
    for await (const result of walk) {
      rest.push(result);
    }

    expect(record.profile.packageNo).toBe('CS-15');
    expect(rest).toHaveLength(1);
    expect(rest[0]?.ok === true && rest[0].page.rows.map((next) => next.csrnId)).toEqual([
      '127061',
    ]);
    expect(rest[0]?.ok === true && rest[0].page.hasNext).toBe(false);
  });

  it('keeps a polite gap between CMS requests', async () => {
    serveHome();
    servePost(isNextPage, { status: 200, body: fixture('listing-last.html') });

    const results: ListingPageResult[] = [];
    for await (const result of client().iterateListingPages({ maxPages: 20 })) {
      results.push(result);
    }

    expect(results).toHaveLength(2);
    expect(sleeps.length).toBeGreaterThan(0);
    expect(sleeps.every((ms) => ms > 0 && ms <= 500)).toBe(true);
  });

  it('reports an expired form state as a parse failure, not an empty notice', async () => {
    serveHome();
    servePost(isDetail, { status: 200, body: fixture('not-a-profile.html') });
    const cms = client();
    const page = await firstPage(cms.iterateListingPages({ maxPages: 20 }));

    const read = cms.readCsrn(page, firstRow(page), { noticeId: 'ADB-CSRN-120545', files: null });

    await expect(read).rejects.toBeInstanceOf(UpstreamParseError);
    await expect(read).rejects.toThrow(/CSRN 120545/u);
  });

  it('yields a failed home page as a failure and stops', async () => {
    serveHome(500, 4);

    const results: ListingPageResult[] = [];
    for await (const result of client().iterateListingPages({ maxPages: 20 })) {
      results.push(result);
    }

    expect(results).toEqual([expect.objectContaining({ ok: false, pageNumber: 1 })]);
  });

  it('cannot skip a failed page: the next signed offset lived in it', async () => {
    serveHome();
    servePost(isNextPage, { status: 400, body: 'bad request' });

    const results: ListingPageResult[] = [];
    for await (const result of client().iterateListingPages({ maxPages: 20 })) {
      results.push(result);
    }

    expect(results.map((result) => result.ok)).toEqual([true, false]);
    expect(results[1]).toMatchObject({ pageNumber: 2, error: { status: 400 } });
  });

  it('stops at maxPages and says more pages were left', async () => {
    serveHome();

    const results: ListingPageResult[] = [];
    for await (const result of client().iterateListingPages({ maxPages: 1 })) {
      results.push(result);
    }

    expect(results).toHaveLength(1);
    expect(results[0]?.ok === true && results[0].page.hasNext).toBe(true);
  });
});
