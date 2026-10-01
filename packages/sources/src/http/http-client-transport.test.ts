import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamHttpError, UpstreamTransportError } from '../errors.js';
import { CookieJar } from './cookie-jar.js';
import { HttpClient } from './http-client.js';
import type { HttpClientOptions } from './http-types.js';
import { ADB_RETRY_POLICY } from './retry-policy.js';
import { realSleep } from './timing.js';

const ORIGIN = 'https://selfservice.adb.org';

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
    upstream: 'adb',
    userAgent: 'PintellTest/1.0',
    timeoutMs: 5_000,
    retry: ADB_RETRY_POLICY,
    maxResponseBytes: 64,
    dispatcher: agent,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    ...overrides,
  });
}

describe('response size cap', () => {
  it('refuses a body past the cap and does not retry it', async () => {
    agent.get(ORIGIN).intercept({ path: '/huge' }).reply(200, 'x'.repeat(65));

    const failure = await client()
      .getText(`${ORIGIN}/huge`)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(UpstreamTransportError);
    expect(failure).toMatchObject({ reason: 'too_large' });
    expect(sleeps).toEqual([]);
  });

  it('refuses up front when Content-Length already says too much', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/declared' })
      .reply(200, 'small', { headers: { 'content-length': '100000' } });

    await expect(client().getText(`${ORIGIN}/declared`)).rejects.toMatchObject({
      reason: 'too_large',
    });
  });
});

describe('redirects', () => {
  it('follows a same-host redirect and reports the final URL', async () => {
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/start' }).reply(302, '', { headers: { location: '/landed' } });
    pool.intercept({ path: '/landed' }).reply(200, 'here');

    const response = await client().getText(`${ORIGIN}/start`);

    expect(response).toMatchObject({ text: 'here', url: `${ORIGIN}/landed` });
  });

  it('turns a POST answered with 302 into a GET, as browsers do', async () => {
    const pool = agent.get(ORIGIN);
    pool
      .intercept({ path: '/submit', method: 'POST' })
      .reply(302, '', { headers: { location: '/result' } });
    pool.intercept({ path: '/result', method: 'GET' }).reply(200, 'done');

    const response = await client().postForm(`${ORIGIN}/submit`, [['a', '1']]);

    expect(response.text).toBe('done');
  });

  it('refuses a redirect to another host', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/away' })
      .reply(301, '', { headers: { location: 'https://evil.example/' } });

    const response = client().getText(`${ORIGIN}/away`);

    await expect(response).rejects.toBeInstanceOf(UpstreamHttpError);
    await expect(response).rejects.toThrow('redirect to evil.example refused');
  });

  it('refuses a downgrade from HTTPS to plain HTTP on the same host', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/plain' })
      .reply(302, '', { headers: { location: 'http://selfservice.adb.org/plain' } });

    await expect(client().getText(`${ORIGIN}/plain`)).rejects.toThrow(/refused/u);
  });
});

describe('session cookies', () => {
  it('sends back what the server set, across redirects and later requests', async () => {
    const jar = new CookieJar();
    const pool = agent.get(ORIGIN);
    pool
      .intercept({ path: '/home' })
      .reply(302, '', { headers: { location: '/page', 'set-cookie': 'JSESSIONID=s1; Path=/' } });
    pool.intercept({ path: '/page', headers: { cookie: 'JSESSIONID=s1' } }).reply(200, 'page');
    pool
      .intercept({ path: '/next', method: 'POST', headers: { cookie: 'JSESSIONID=s1' } })
      .reply(200, 'next');

    const http = client({ cookieJar: jar });
    expect((await http.getText(`${ORIGIN}/home`)).text).toBe('page');
    expect((await http.postForm(`${ORIGIN}/next`, [['event', 'goto']])).text).toBe('next');
  });
});

describe('timeouts and aborts', () => {
  it('reports a slow answer as a timeout', async () => {
    agent.get(ORIGIN).intercept({ path: '/slow' }).reply(200, 'late').delay(500);

    const failure = await client({ timeoutMs: 50, retry: { ...ADB_RETRY_POLICY, attempts: 1 } })
      .getText(`${ORIGIN}/slow`)
      .catch((error: Error) => error);

    expect(failure).toBeInstanceOf(UpstreamTransportError);
    expect(failure).toMatchObject({ reason: 'timeout' });
  });

  it('gives a file its own, longer budget than a page', async () => {
    agent.get(ORIGIN).intercept({ path: '/file', method: 'POST' }).reply(200, 'bytes').delay(100);

    const file = await client({ timeoutMs: 50 }).downloadForm(`${ORIGIN}/file`, [], {
      timeoutMs: 2_000,
    });

    expect(new TextDecoder().decode(file.bytes)).toBe('bytes');
  });

  it("treats the caller's abort as final, never as something to retry", async () => {
    agent.get(ORIGIN).intercept({ path: '/any' }).reply(200, 'late').delay(500);
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort();
    }, 20);

    const failure = await client()
      .getText(`${ORIGIN}/any`, { signal: controller.signal })
      .catch((error: Error) => error);

    expect(failure).toMatchObject({ reason: 'aborted' });
    expect(sleeps).toEqual([]);
  });
});

describe('aborts during a pause', () => {
  it('reports an abort during a backoff as aborted, not as a bare timer error', async () => {
    agent.get(ORIGIN).intercept({ path: '/busy' }).reply(503, 'busy');
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort();
    }, 20);

    await expect(
      client({ sleep: realSleep }).getText(`${ORIGIN}/busy`, { signal: controller.signal }),
    ).rejects.toMatchObject({ kind: 'transport', reason: 'aborted' });
  });
});

describe('politeness', () => {
  it('keeps the configured gap between the end of one request and the next', async () => {
    let now = 10_000;
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/a' }).reply(200, 'a');
    pool.intercept({ path: '/b' }).reply(200, 'b');
    const http = client({ requestGapMs: 500, clock: () => new Date(now) });

    await http.getText(`${ORIGIN}/a`);
    now += 200;
    await http.getText(`${ORIGIN}/b`);

    expect(sleeps).toEqual([300]);
  });
});
