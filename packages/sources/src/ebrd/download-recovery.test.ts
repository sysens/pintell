import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveEbrdConfig } from './config.js';
import { EbrdHttpClient } from './http-client.js';
import type { EbrdSessionEvent } from './opportunity-types.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const MAIN = '/delta/mainMenu.html';
const CAS = '/cas/login';
const FILE_PATH = '/delta/select/downloadDocument.html';
const FILE = `${ORIGIN}${FILE_PATH}?questionId=1&supplierListId=2&pqqId=3&docIndex=0`;
const credentials = { email: 'test@example.com', password: 'test-password' };
const LOGIN = `<form method="post" action="/cas/login">
  <input type="hidden" name="execution" value="csrf-state">
  <input type="text" name="username"><input type="password" name="password">
</form>`;
const DASHBOARD = '<a href="/delta/logout.jsp">Logout</a>';
/** What ECEPP serves a session another sign-in of the account replaced. */
const SIGNED_OUT = `<title>Logout | ECEPP</title><a href="${MAIN}">Login / Register</a>`;
const PDF = Buffer.from('%PDF-1.7 tender file');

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

/** The answers to the file request, in order: HTML text is served as a page, a Buffer as a PDF. */
function answers(...bodies: readonly (string | Buffer)[]): void {
  for (const body of bodies)
    agent
      .get(ORIGIN)
      .intercept({ path: (path) => path.startsWith(FILE_PATH) })
      .reply(200, body, {
        headers: { 'content-type': typeof body === 'string' ? 'text/html' : 'application/pdf' },
      });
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

describe('ECEPP file downloads and the session', () => {
  it('signs in again when a file request finds the session signed out, and gets the file', async () => {
    answers(SIGNED_OUT, PDF);
    const file = await client.downloadFile(FILE);
    expect(Buffer.from(file.bytes).toString()).toBe('%PDF-1.7 tender file');
    expect(posts).toBe(2);
    expect(events).toMatchObject([
      {
        kind: 'relogin',
        request: 'download',
        page: { kind: 'signed-out', title: 'Logout | ECEPP' },
      },
    ]);
  });

  it('does not sign in again for a page about the file itself, and says what was served', async () => {
    answers('<title>Document not available</title><p>The document was withdrawn.</p>');
    await expect(client.downloadFile(FILE)).rejects.toThrow(
      'answered with a page, not a file: other page "Document not available"',
    );
    expect(posts).toBe(1);
    expect(events.map((event) => [event.kind, event.request])).toEqual([['dropped', 'download']]);
  });

  it('gives up after one fresh sign-in, and drops that session too', async () => {
    answers(SIGNED_OUT, SIGNED_OUT);
    await expect(client.downloadFile(FILE)).rejects.toThrow(
      'answered with a page after a fresh sign-in: signed-out page "Logout | ECEPP"',
    );
    expect(posts).toBe(2);
    expect(events.map((event) => [event.kind, event.request])).toEqual([['dropped', 'download']]);
  });
});
