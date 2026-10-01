import { readFileSync } from 'node:fs';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EbrdHttpClient, type EbrdHttpClientOptions } from './http-client.js';
import { resolveEbrdConfig } from './config.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const MAIN = '/delta/mainMenu.html';
const CAS = '/cas/login';
const LIST = '/delta/noticeSearchResults.html';
const NOTICE = '/delta/viewNotice.html?displayNoticeId=46391118';
const ACCESS = '/delta/respondToNotice.html?noticeId=46391118';
const EXERCISE = '/delta/select/questionnaireResponse.html?id=123';
const credentials = { email: 'test@example.com', password: 'test-password*&' };
const LOGIN = `<form method="post" action="/cas/login">
  <input type="hidden" name="execution" value="csrf-state">
  <input type="hidden" name="_eventId" value="submit">
  <input type="text" name="username"><input type="password" name="password">
  <input type="submit" name="submit" value="Login">
</form>`;
const DETAIL =
  readFileSync(new URL('./__fixtures__/detail.html', import.meta.url), 'utf8') +
  `<a href="${ACCESS}">Access Opportunity</a>`;
const LISTING = readFileSync(new URL('./__fixtures__/listing.html', import.meta.url), 'utf8');
const TABLE = `<table><tr><td>46390997</td><td><a href="${EXERCISE}">Rehabilitation of water supply</a></td></tr></table>`;
const DASHBOARD = '<a href="/delta/logout.jsp">Logout</a>';
let agent: MockAgent;
let client: EbrdHttpClient;
let posts: number;
let loginWorks: boolean;
let phases: string[];

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  posts = 0;
  loginWorks = true;
  phases = [];
  client = makeClient();
});
afterEach(async () => {
  await client.close();
  await agent.close();
});
function makeClient(options: EbrdHttpClientOptions = {}): EbrdHttpClient {
  return new EbrdHttpClient(resolveEbrdConfig({ requestGapMs: 0 }), {
    credentials,
    transport: { dispatcher: agent },
    onLogin: (phase) => {
      phases.push(phase);
    },
    ...options,
  });
}
function login(): void {
  const pool = agent.get(ORIGIN);
  pool.intercept({ path: MAIN }).reply(302, '', { headers: { location: CAS } });
  pool
    .intercept({ path: CAS })
    .reply(200, LOGIN, {
      headers: { 'set-cookie': 'cas-state=valid; Path=/cas; Secure; HttpOnly' },
    })
    .persist();
  pool
    .intercept({
      path: CAS,
      method: 'POST',
      headers: { cookie: 'cas-state=valid' },
      body: (body) => {
        const form = new URLSearchParams(body);
        return (
          form.get('username') === credentials.email &&
          form.get('password') === credentials.password &&
          form.get('execution') === 'csrf-state' &&
          form.get('_eventId') === 'submit' &&
          form.get('submit') === 'Login'
        );
      },
    })
    .reply(() => {
      posts++;
      return loginWorks
        ? {
            statusCode: 302,
            data: '',
            responseOptions: {
              headers: {
                location: 'http://ecepp.ebrd.com/delta/home',
                'set-cookie': 'session=valid; Path=/delta; Secure; HttpOnly',
              },
            },
          }
        : { statusCode: 200, data: LOGIN };
    })
    .persist();
  pool
    .intercept({ path: '/delta/home', headers: { cookie: 'session=valid' } })
    .reply(200, DASHBOARD)
    .persist();
  pool
    .intercept({ path: MAIN, headers: { cookie: 'session=valid' } })
    .reply(200, DASHBOARD)
    .persist();
}
function notice(): void {
  agent.get(ORIGIN).intercept({ path: NOTICE }).reply(200, DETAIL).persist();
  agent
    .get(ORIGIN)
    .intercept({ path: ACCESS, headers: { cookie: 'session=valid' } })
    .reply(200, TABLE)
    .persist();
  agent
    .get(ORIGIN)
    .intercept({ path: EXERCISE, headers: { cookie: 'session=valid' } })
    .reply(200, '<h1>Rehabilitation of water supply</h1><a href="/documents">Download</a>')
    .persist();
}

describe('browser-free ECEPP HTTP session', () => {
  it('serializes concurrent notice requests without racing login or cookies', async () => {
    login();
    notice();
    const results = await Promise.all([client.open('46391118'), client.open('46391118')]);
    expect(results).toHaveLength(2);
    expect(posts).toBe(1);
  });
  it('logs in before scraping, posts current CAS fields, retains cookies and stops at the exercise', async () => {
    login();
    notice();
    agent
      .get(ORIGIN)
      .intercept({ path: LIST, headers: { cookie: 'session=valid' } })
      .reply(200, LISTING);
    expect(await client.fetchListing()).toHaveLength(3);
    expect((await client.open('46391118')).url).toBe(ORIGIN + EXERCISE);
    await client.open('46391118');
    expect(posts).toBe(1);
    expect(phases).toEqual(['portal']);
    agent.assertNoPendingInterceptors();
  });

  it('does not submit credentials when the protected entry is already authenticated', async () => {
    client = makeClient({ credentials: undefined });
    agent
      .get(ORIGIN)
      .intercept({ path: MAIN })
      .reply(200, DASHBOARD, { headers: { 'set-cookie': 'session=valid; Path=/delta; Secure' } });
    notice();
    await client.open('46391118');
    expect(posts).toBe(0);
    expect(phases).toEqual([]);
  });

  it('renews only a session that expires when Access Opportunity redirects to CAS', async () => {
    login();
    agent
      .get(ORIGIN)
      .intercept({ path: LIST })
      .reply(200, LISTING, {
        headers: { 'set-cookie': 'session=; Path=/delta; Max-Age=0; Secure' },
      });
    agent
      .get(ORIGIN)
      .intercept({ path: ACCESS })
      .reply(302, '', { headers: { location: CAS } });
    notice();
    await client.fetchListing();
    await client.open('46391118');
    expect(posts).toBe(2);
    expect(phases).toEqual(['portal', 'opportunity']);
  });

  it('accepts a direct exercise redirect and verifies its identity', async () => {
    login();
    agent
      .get(ORIGIN)
      .intercept({ path: ACCESS })
      .reply(302, '', { headers: { location: EXERCISE } });
    notice();
    expect((await client.open('46391118')).stage).toBe('opportunity-opened');
  });

  it('follows an explicit HTML refresh without running JavaScript', async () => {
    login();
    agent
      .get(ORIGIN)
      .intercept({ path: ACCESS })
      .reply(200, `<meta http-equiv="refresh" content="0; url=${EXERCISE}">`);
    notice();
    expect((await client.open('46391118')).stage).toBe('opportunity-opened');
  });

  it('rejects the wrong exercise after a direct redirect', async () => {
    login();
    agent.get(ORIGIN).intercept({ path: NOTICE }).reply(200, DETAIL);
    agent
      .get(ORIGIN)
      .intercept({ path: ACCESS })
      .reply(302, '', { headers: { location: EXERCISE } });
    agent.get(ORIGIN).intercept({ path: EXERCISE }).reply(200, '<h1>Different tender</h1>');
    await expect(client.open('46391118')).rejects.toThrow(/does not identify/u);
  });

  it('does not retry a rejected password', async () => {
    loginWorks = false;
    login();
    await expect(client.fetchListing()).rejects.toThrow(/login failed/u);
    expect(posts).toBe(1);
  });

  it('requires credentials only if the entry redirects to login', async () => {
    client = makeClient({ credentials: undefined });
    login();
    await expect(client.fetchListing()).rejects.toThrow(/EBRD_EMAIL/u);
    expect(posts).toBe(0);
  });

  it('refuses a foreign redirect or changed HTTPS port before any credential submission', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: MAIN })
      .reply(302, '', { headers: { location: 'https://ecepp.ebrd.com:444/login?token=private' } });
    const error = await client.fetchListing().catch((caught: Error) => caught);
    expect(error).toMatchObject({ kind: 'http', status: 302 });
    if (!(error instanceof Error)) throw new Error('Expected a redirect failure');
    expect(error.message).not.toContain('private');
    expect(posts).toBe(0);
  });

  it('rejects invalid ids, concurrent session use and cancellation', async () => {
    await expect(client.open('x&token=private')).rejects.toThrow();
    await expect(client.fetchListing(AbortSignal.abort())).rejects.toThrow();
    await client.close();
    await expect(client.fetchListing()).rejects.toThrow(/closed/u);
  });
});
