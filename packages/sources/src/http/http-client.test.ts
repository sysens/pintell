import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamTransportError } from '../errors.js';
import { HttpClient } from './http-client.js';
import type { HttpClientOptions } from './http-types.js';
import { EBRD_RETRY_POLICY, WORLDBANK_RETRY_POLICY } from './retry-policy.js';

const ORIGIN = 'https://search.worldbank.org';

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

function client(overrides: Partial<HttpClientOptions> = {}): HttpClient {
  return new HttpClient({
    upstream: 'worldbank-notices',
    userAgent: 'PintellTest/1.0',
    timeoutMs: 5_000,
    retry: WORLDBANK_RETRY_POLICY,
    maxResponseBytes: 1024,
    dispatcher: agent,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    ...overrides,
  });
}

describe('HttpClient retry policy', () => {
  it('sends the configured User-Agent and returns the decoded body', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/ok', headers: { 'user-agent': 'PintellTest/1.0' } })
      .reply(200, 'héllo', { headers: { 'content-type': 'text/plain; charset=utf-8' } });

    const response = await client().getText(`${ORIGIN}/ok`);

    expect(response).toMatchObject({ status: 200, text: 'héllo', url: `${ORIGIN}/ok` });
  });

  it('retries a 503 after the backoff and succeeds', async () => {
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/flaky' }).reply(503, 'busy');
    pool.intercept({ path: '/flaky' }).reply(200, 'ok');

    const response = await client().getText(`${ORIGIN}/flaky`);

    expect(response.text).toBe('ok');
    expect(sleeps).toEqual([1500]);
  });

  it('gives up after the last attempt with the final status', async () => {
    agent.get(ORIGIN).intercept({ path: '/down' }).reply(502, 'bad gateway').times(4);

    const failure = await client()
      .getText(`${ORIGIN}/down`)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(UpstreamHttpError);
    expect(failure).toMatchObject({ status: 502, upstream: 'worldbank-notices' });
    expect(sleeps).toEqual([1500, 3000, 6000]);
  });

  it('never retries a plain 4xx: the request itself is wrong', async () => {
    agent.get(ORIGIN).intercept({ path: '/missing' }).reply(404, 'nope');

    await expect(client().getText(`${ORIGIN}/missing`)).rejects.toMatchObject({ status: 404 });
    expect(sleeps).toEqual([]);
  });

  it('returns an accepted non-2xx status as an answer', async () => {
    agent.get(ORIGIN).intercept({ path: '/absent' }).reply(404, 'not here');

    const response = await client().getText(`${ORIGIN}/absent`, { acceptStatus: [404] });

    expect(response.status).toBe(404);
    expect(response.text).toBe('not here');
  });

  it("waits for the server's Retry-After on a 429", async () => {
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/limited' }).reply(429, '', { headers: { 'retry-after': '7' } });
    pool.intercept({ path: '/limited' }).reply(200, 'ok');

    await client().getText(`${ORIGIN}/limited`);

    expect(sleeps).toEqual([7000]);
  });

  it('retries a connection failure', async () => {
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/reset' }).replyWithError(new Error('socket hang up'));
    pool.intercept({ path: '/reset' }).reply(200, 'ok');

    expect((await client().getText(`${ORIGIN}/reset`)).text).toBe('ok');
    expect(sleeps).toHaveLength(1);
  });
});

describe('HttpClient under the EBRD policy', () => {
  const ebrd = (): HttpClient => client({ upstream: 'ebrd', retry: EBRD_RETRY_POLICY });

  it('does not retry a 429: the portal bans the IP that insists', async () => {
    agent.get(ORIGIN).intercept({ path: '/list' }).reply(429, 'slow down');

    await expect(ebrd().getText(`${ORIGIN}/list`)).rejects.toMatchObject({ status: 429 });
    expect(sleeps).toEqual([]);
  });

  it('retries a 5xx exactly once, half a second later', async () => {
    agent.get(ORIGIN).intercept({ path: '/list' }).reply(503, 'busy').times(2);

    await expect(ebrd().getText(`${ORIGIN}/list`)).rejects.toMatchObject({ status: 503 });
    expect(sleeps).toEqual([500]);
  });

  it('gives a failing connection one retry and then stops', async () => {
    agent.get(ORIGIN).intercept({ path: '/list' }).replyWithError(new Error('ETIMEDOUT')).times(2);

    const failure = await ebrd()
      .getText(`${ORIGIN}/list`)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(UpstreamTransportError);
    expect(failure).toMatchObject({ reason: 'network' });
    expect(sleeps).toEqual([500]);
  });
});

describe('HttpClient forms', () => {
  it('posts fields url-encoded in order, the way a browser form does', async () => {
    let seen = '';
    agent
      .get(ORIGIN)
      .intercept({
        path: '/form',
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: (body) => {
          seen = body;
          return true;
        },
      })
      .reply(200, 'ok');

    await client({ retry: { ...WORLDBANK_RETRY_POLICY, retryMethods: ['GET', 'POST'] } }).postForm(
      `${ORIGIN}/form`,
      [
        ['event', 'goto'],
        ['value', '26 jW!'],
      ],
    );

    expect(seen).toBe('event=goto&value=26+jW%21');
  });
});

describe('HttpClient.downloadForm', () => {
  it('keeps the answer as bytes and reads the file name the server gives', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/file', method: 'POST' })
      .reply(200, Buffer.from([0x25, 0x50, 0x44, 0x46, 0xff]), {
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': "attachment; filename*=UTF-8''Terms%20of%20Reference.pdf",
        },
      });

    const file = await client().downloadForm(`${ORIGIN}/file`, [['event', 'view']]);

    expect(file.filename).toBe('Terms of Reference.pdf');
    // Not decoded as text: 0xff survives.
    expect([...file.bytes]).toEqual([0x25, 0x50, 0x44, 0x46, 0xff]);
  });

  it('lets one request raise the size cap a page is held to', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/big', method: 'POST' })
      .reply(200, Buffer.alloc(2048), { headers: { 'content-type': 'application/pdf' } });

    const file = await client().downloadForm(`${ORIGIN}/big`, [], { maxResponseBytes: 4096 });

    expect(file.bytes.byteLength).toBe(2048);
    expect(file.filename).toBeNull();
  });
});
