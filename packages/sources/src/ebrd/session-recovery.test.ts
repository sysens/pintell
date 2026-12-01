import { readFileSync } from 'node:fs';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveEbrdConfig } from './config.js';
import { EbrdHttpClient } from './http-client.js';
import type { EbrdSessionEvent } from './opportunity-types.js';
import { diagnosePage } from './page-diagnosis.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const MAIN = '/delta/mainMenu.html';
const CAS = '/cas/login';
const LIST = '/delta/noticeSearchResults.html';
const credentials = { email: 'test@example.com', password: 'test-password' };
const LOGIN = `<form method="post" action="/cas/login">
  <input type="hidden" name="execution" value="csrf-state">
  <input type="text" name="username"><input type="password" name="password">
</form>`;
const DASHBOARD = '<a href="/delta/logout.jsp">Logout</a>';
/** What ECEPP serves a session it has dropped: the public page, signed out. */
const SIGNED_OUT = `<title>Search Opportunities | ECEPP</title>
  <a href="${MAIN}">Login / Register</a>`;
const LISTING = readFileSync(new URL('./__fixtures__/listing.html', import.meta.url), 'utf8');

let agent: MockAgent;
let client: EbrdHttpClient;
let posts: number;
let events: EbrdSessionEvent[];

/** Every sign-in succeeds; the signed-in entry is registered first so it wins when a cookie is sent. */
function portal(): void {
  const pool = agent.get(ORIGIN);
  pool
    .intercept({ path: MAIN, headers: { cookie: 'session=valid' } })
    .reply(200, DASHBOARD)
    .persist();
  pool
    .intercept({ path: MAIN })
    .reply(302, '', { headers: { location: CAS } })
    .persist();
  pool
    .intercept({ path: CAS })
    .reply(200, LOGIN, { headers: { 'set-cookie': 'cas-state=valid; Path=/cas; Secure' } })
    .persist();
  pool
    .intercept({ path: CAS, method: 'POST', headers: { cookie: 'cas-state=valid' } })
    .reply(() => {
      posts++;
      return {
        statusCode: 302,
        data: '',
        responseOptions: {
          headers: {
            location: `${ORIGIN}/delta/home`,
            'set-cookie': 'session=valid; Path=/delta; Secure',
          },
        },
      };
    })
    .persist();
  pool.intercept({ path: '/delta/home' }).reply(200, DASHBOARD).persist();
}

function listing(...pages: readonly string[]): void {
  for (const page of pages) agent.get(ORIGIN).intercept({ path: LIST }).reply(200, page);
}

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  posts = 0;
  events = [];
  client = new EbrdHttpClient(resolveEbrdConfig({ requestGapMs: 0 }), {
    credentials,
    transport: { dispatcher: agent },
    onSession: (event) => {
      events.push(event);
    },
  });
  portal();
});

afterEach(async () => {
  await client.close();
  await agent.close();
});

describe('ECEPP session recovery', () => {
  it('signs in again when the portal drops the session, and resumes the same request', async () => {
    listing(SIGNED_OUT, LISTING);
    expect(await client.fetchListing()).toHaveLength(3);
    expect(posts).toBe(2);
    expect(events).toEqual([
      {
        kind: 'relogin',
        request: 'listing',
        page: {
          kind: 'signed-out',
          url: ORIGIN + LIST,
          status: 200,
          title: 'Search Opportunities | ECEPP',
        },
      },
    ]);
  });

  it('discards a session it cannot recover, says what the portal answered, and starts afresh', async () => {
    listing(SIGNED_OUT, SIGNED_OUT, LISTING);
    await expect(client.fetchListing()).rejects.toThrow(
      'unexpected page after a fresh sign-in: signed-out page "Search Opportunities | ECEPP" ' +
        `at ${ORIGIN}${LIST} (HTTP 200)`,
    );
    expect(events.map((event) => [event.kind, event.request])).toEqual([['dropped', 'listing']]);
    expect(await client.fetchListing()).toHaveLength(3);
    expect(posts).toBe(3);
  });

  it('discards a session whose connection failed, so the next read signs in on a fresh one', async () => {
    agent.get(ORIGIN).intercept({ path: LIST }).replyWithError(new Error('socket hang up'));
    listing(LISTING);
    await expect(client.fetchListing()).rejects.toThrow('failed');
    expect(await client.fetchListing()).toHaveLength(3);
    expect(posts).toBe(2);
  });
});

describe('ECEPP Response Manager in a dropped session', () => {
  const MANAGER = '/delta/suppliers/select/addToList.html';
  const RESPONSES = `<title>Response Manager | ECEPP</title><table id="responses"><tr>
    <td>202612141000</td><td>Kyrgyz Republic</td><td>42568600</td>
    <td><a href="/delta/select/questionnaireResponse.html?id=47818592">Bishkek Water</a></td>
  </tr></table>`;

  it('signs in again instead of reading a signed-out page as a Response Manager with no rows', async () => {
    agent.get(ORIGIN).intercept({ path: MANAGER }).reply(200, SIGNED_OUT);
    agent.get(ORIGIN).intercept({ path: MANAGER }).reply(200, RESPONSES);
    expect(await client.accessedExercises()).toEqual([
      { eceppId: '42568600', exerciseId: '47818592', name: 'Bishkek Water' },
    ]);
    expect(posts).toBe(2);
    expect(events.map((event) => [event.kind, event.request, event.page.kind])).toEqual([
      ['relogin', 'responses', 'signed-out'],
    ]);
  });

  it('fails the read, and drops the session, when a fresh sign-in is still not served it', async () => {
    agent.get(ORIGIN).intercept({ path: MANAGER }).reply(200, SIGNED_OUT).times(2);
    await expect(client.accessedExercises()).rejects.toThrow(
      'unexpected page after a fresh sign-in',
    );
    expect(events.map((event) => [event.kind, event.request])).toEqual([['dropped', 'responses']]);
  });
});

describe('diagnosePage', () => {
  it('keeps session tokens and e-mail addresses out of what it reports', () => {
    const page = diagnosePage({
      url: `${ORIGIN}/delta/home.html?jsessionid=secret-token&id=5`,
      status: 200,
      contentType: 'text/html',
      text: '<title>Welcome   test@example.com</title>',
    });
    expect(page).toEqual({
      kind: 'other',
      url: `${ORIGIN}/delta/home.html?id=5`,
      status: 200,
      title: 'Welcome <email>',
    });
  });
});
