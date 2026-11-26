import { readFileSync } from 'node:fs';
import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EbrdHttpClient, type EbrdHttpClientOptions } from './http-client.js';
import { resolveEbrdConfig } from './config.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const MAIN = '/delta/mainMenu.html';
const CAS = '/cas/login';
const LIST = '/delta/noticeSearchResults.html';
const credentials = { email: 'test@example.com', password: 'test-password*&' };
const LOGIN = `<form method="post" action="/cas/login">
  <input type="hidden" name="execution" value="csrf-state">
  <input type="hidden" name="_eventId" value="submit">
  <input type="text" name="username"><input type="password" name="password">
  <input type="submit" name="submit" value="Login">
</form>`;
const MFA = readFileSync(new URL('./__fixtures__/mfa.html', import.meta.url), 'utf8');
const REJECTED = readFileSync(new URL('./__fixtures__/mfa-rejected.html', import.meta.url), 'utf8');
const LISTING = readFileSync(new URL('./__fixtures__/listing.html', import.meta.url), 'utf8');
const DASHBOARD = '<a href="/delta/logout.jsp">Logout</a>';

let agent: MockAgent;
let client: EbrdHttpClient;
let otpCalls: Date[];
let resends: number;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  otpCalls = [];
  resends = 0;
});
afterEach(async () => {
  await client.close();
  await agent.close();
});

function makeClient(options: EbrdHttpClientOptions = {}): EbrdHttpClient {
  return new EbrdHttpClient(resolveEbrdConfig({ requestGapMs: 0 }), {
    credentials,
    transport: { dispatcher: agent },
    ...options,
  });
}

function otp(tokens: string[]): EbrdHttpClientOptions['otp'] {
  return async (since) => {
    await Promise.resolve();
    otpCalls.push(since);
    const token = tokens[otpCalls.length - 1];
    if (token === undefined) throw new Error('no further token expected');
    return token;
  };
}

function casEntry(casPage: string, resumedPage?: string): void {
  const pool = agent.get(ORIGIN);
  pool.intercept({ path: MAIN }).reply(302, '', { headers: { location: CAS } });
  let visits = 0;
  pool
    .intercept({ path: CAS })
    .reply(() => {
      visits++;
      return {
        statusCode: 200,
        data: visits === 1 ? casPage : (resumedPage ?? casPage),
        responseOptions: {
          headers: { 'set-cookie': 'cas-state=valid; Path=/cas; Secure; HttpOnly' },
        },
      };
    })
    .persist();
}

function credentialPost(answer: string): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: CAS,
      method: 'POST',
      body: (body) => new URLSearchParams(body).get('username') === credentials.email,
    })
    .reply(200, answer);
}

function tokenPost(token: string, outcome: 'ok' | 'rejected' | 'unauthorized'): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: CAS,
      method: 'POST',
      headers: { cookie: 'cas-state=valid' },
      body: (body) => {
        const form = new URLSearchParams(body);
        return form.get('token') === token && form.get('_eventId') === 'submit';
      },
    })
    .reply(() => {
      if (outcome === 'unauthorized') return { statusCode: 401, data: '' };
      if (outcome === 'rejected') return { statusCode: 200, data: REJECTED };
      return {
        statusCode: 302,
        data: '',
        responseOptions: {
          headers: {
            location: `${ORIGIN}/delta/home`,
            'set-cookie': 'session=valid; Path=/delta; Secure; HttpOnly',
          },
        },
      };
    });
}

function resendPost(): void {
  agent
    .get(ORIGIN)
    .intercept({
      path: CAS,
      method: 'POST',
      body: (body) => new URLSearchParams(body).get('_eventId') === 'resend',
    })
    .reply(() => {
      resends++;
      return { statusCode: 200, data: MFA };
    });
}

function signedInPages(): void {
  const pool = agent.get(ORIGIN);
  pool
    .intercept({ path: '/delta/home', headers: { cookie: 'session=valid' } })
    .reply(200, DASHBOARD)
    .persist();
  pool
    .intercept({ path: MAIN, headers: { cookie: 'session=valid' } })
    .reply(200, DASHBOARD)
    .persist();
  pool
    .intercept({ path: LIST, headers: { cookie: 'session=valid' } })
    .reply(200, LISTING)
    .persist();
}

describe('ECEPP MFA sign-in', () => {
  it('asks for a token email, submits the code and scrapes on', async () => {
    casEntry(LOGIN);
    credentialPost(MFA);
    resendPost();
    tokenPost('144179', 'ok');
    signedInPages();
    client = makeClient({ otp: otp(['144179']) });
    expect(await client.fetchListing()).toHaveLength(3);
    expect(otpCalls).toHaveLength(1);
    expect(resends).toBe(1);
    agent.assertNoPendingInterceptors();
  });

  it('asks for a fresh token by email when the first one is rejected', async () => {
    casEntry(LOGIN);
    credentialPost(MFA);
    resendPost();
    tokenPost('111111', 'rejected');
    resendPost();
    tokenPost('222222', 'ok');
    signedInPages();
    client = makeClient({ otp: otp(['111111', '222222']) });
    expect(await client.fetchListing()).toHaveLength(3);
    expect(otpCalls).toHaveLength(2);
    expect(resends).toBe(2);
    agent.assertNoPendingInterceptors();
  });

  it('recovers from a spent token refused with HTTP 401', async () => {
    casEntry(LOGIN, MFA);
    credentialPost(MFA);
    resendPost();
    tokenPost('111111', 'unauthorized');
    resendPost();
    tokenPost('222222', 'ok');
    signedInPages();
    client = makeClient({ otp: otp(['111111', '222222']) });
    expect(await client.fetchListing()).toHaveLength(3);
    expect(resends).toBe(2);
    agent.assertNoPendingInterceptors();
  });

  it('fails the login when the fresh token is rejected too', async () => {
    casEntry(LOGIN);
    credentialPost(MFA);
    resendPost();
    tokenPost('111111', 'rejected');
    resendPost();
    tokenPost('222222', 'rejected');
    client = makeClient({ otp: otp(['111111', '222222']) });
    await expect(client.fetchListing()).rejects.toThrow('MFA token was not accepted');
    expect(resends).toBe(2);
  });

  it('does not resubmit a refused code when the resend brings no new email', async () => {
    casEntry(LOGIN);
    credentialPost(MFA);
    resendPost();
    tokenPost('111111', 'rejected');
    resendPost();
    client = makeClient({ otp: otp(['111111', '111111']) });
    await expect(client.fetchListing()).rejects.toThrow('MFA token was not accepted');
    expect(resends).toBe(2);
    expect(otpCalls).toHaveLength(2);
    agent.assertNoPendingInterceptors();
  });

  it('still fails without an OTP mailbox configured', async () => {
    casEntry(LOGIN);
    credentialPost(MFA);
    client = makeClient();
    await expect(client.fetchListing()).rejects.toThrow('MFA token required');
    expect(resends).toBe(0);
  });

  it('asks for a new email when CAS resumes straight on the MFA page', async () => {
    casEntry(MFA);
    resendPost();
    tokenPost('144179', 'ok');
    signedInPages();
    client = makeClient({ otp: otp(['144179']) });
    expect(await client.fetchListing()).toHaveLength(3);
    expect(resends).toBe(1);
    expect(otpCalls).toHaveLength(1);
    agent.assertNoPendingInterceptors();
  });
});
