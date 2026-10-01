import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { mockedFetcher, PDF_BYTES } from '../__fixtures__/http.js';

const PUBLIC = { 'files.example.org': ['93.184.216.34'], 'drive.google.com': ['142.250.74.46'] };

describe('DocumentFetcher — one hop', () => {
  it('stores a readable document with its hash and sniffed format', async () => {
    const { agent, fetcher, targets } = mockedFetcher(PUBLIC);
    const seen: Record<string, string>[] = [];
    agent
      .get('https://files.example.org')
      .intercept({
        path: '/tor.pdf',
        headers: (headers) => {
          seen.push(headers);
          return true;
        },
      })
      .reply(200, PDF_BYTES, { headers: { 'content-type': 'application/octet-stream' } });

    const outcome = await fetcher.fetch('https://files.example.org/tor.pdf');

    expect(outcome).toMatchObject({
      kind: 'ok',
      format: 'pdf',
      status: 200,
      contentType: 'application/octet-stream',
      finalUrl: 'https://files.example.org/tor.pdf',
      sha256: createHash('sha256').update(PDF_BYTES).digest('hex'),
    });
    expect(targets.map((target) => target.address)).toEqual(['93.184.216.34']);
    expect(seen[0]).toMatchObject({
      'user-agent': 'PintellTest/1.0',
      'accept-encoding': 'identity',
    });
  });

  it('rewrites a share link before the request', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent
      .get('https://drive.google.com')
      .intercept({ path: '/uc?export=download&id=1AbCdEfGhIjKlMnO' })
      .reply(200, PDF_BYTES);

    const outcome = await fetcher.fetch('https://drive.google.com/file/d/1AbCdEfGhIjKlMnO/view');

    expect(outcome.kind).toBe('ok');
    expect(agent.pendingInterceptors()).toHaveLength(0);
  });

  it('reports an access wall as its own outcome', async () => {
    // Drive answers 200 with a sign-in page; that is not "unreachable".
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent
      .get('https://files.example.org')
      .intercept({ path: '/tor.pdf' })
      .reply(200, '<html><body>You need permission to access this document</body></html>', {
        headers: { 'content-type': 'text/html' },
      });

    expect(await fetcher.fetch('https://files.example.org/tor.pdf')).toMatchObject({
      kind: 'access_denied',
      status: 200,
    });
  });

  it('reads 401 and 403 as access denied and other errors as unreachable', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    const pool = agent.get('https://files.example.org');
    pool.intercept({ path: '/private' }).reply(403, 'Forbidden');
    pool.intercept({ path: '/busy' }).reply(503, 'nope');
    pool.intercept({ path: '/gone' }).reply(404, 'missing');

    expect(await fetcher.fetch('https://files.example.org/private')).toMatchObject({
      kind: 'access_denied',
      status: 403,
    });
    expect(await fetcher.fetch('https://files.example.org/busy')).toMatchObject({
      kind: 'unreachable',
      reason: 'http_error',
      status: 503,
    });
    expect(await fetcher.fetch('https://files.example.org/gone')).toMatchObject({
      kind: 'unreachable',
      status: 404,
    });
  });

  it('treats an empty body as unreachable', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent.get('https://files.example.org').intercept({ path: '/empty' }).reply(200, '');

    expect(await fetcher.fetch('https://files.example.org/empty')).toMatchObject({
      kind: 'unreachable',
      reason: 'empty_body',
    });
  });

  it('keeps unrecognised bytes as the asset with no format', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent
      .get('https://files.example.org')
      .intercept({ path: '/x.bin' })
      .reply(200, Buffer.from([0, 1, 2, 3]));

    expect(await fetcher.fetch('https://files.example.org/x.bin')).toMatchObject({
      kind: 'ok',
      format: null,
    });
  });
});

describe('DocumentFetcher — size cap', () => {
  it('refuses a declared length over the cap without reading the body', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC, { maxBytes: 1024 });
    agent
      .get('https://files.example.org')
      .intercept({ path: '/huge.zip' })
      .reply(200, 'small', { headers: { 'content-length': String(10 * 1024 * 1024 * 1024) } });

    expect(await fetcher.fetch('https://files.example.org/huge.zip')).toMatchObject({
      kind: 'rejected',
      reason: 'too_large',
    });
  });

  it('aborts a body that grows past the cap when no length was declared', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC, { maxBytes: 1024 });
    agent
      .get('https://files.example.org')
      .intercept({ path: '/stream' })
      .reply(200, Buffer.alloc(8192, 0x61));

    expect(await fetcher.fetch('https://files.example.org/stream')).toMatchObject({
      kind: 'rejected',
      reason: 'too_large',
    });
  });
});

describe('DocumentFetcher — refusals and failures', () => {
  it('never connects for a refused URL', async () => {
    // The URL is typed by a stranger; the SSRF guard is the whole defence.
    const { fetcher, targets } = mockedFetcher(PUBLIC);

    for (const raw of [
      'http://169.254.169.254/latest/meta-data/',
      'file:///etc/passwd',
      'http://files.example.org:22/',
    ]) {
      expect((await fetcher.fetch(raw)).kind).toBe('rejected');
    }
    expect(targets).toEqual([]);
  });

  it('reports an unresolvable host as unreachable', async () => {
    const { fetcher, targets } = mockedFetcher(PUBLIC);

    expect(await fetcher.fetch('https://no-such-host.example/tor.pdf')).toMatchObject({
      kind: 'unreachable',
      reason: 'dns_failure',
    });
    expect(targets).toEqual([]);
  });

  it('classifies a refused connection', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent
      .get('https://files.example.org')
      .intercept({ path: '/tor.pdf' })
      .replyWithError(
        Object.assign(new Error('connect ECONNREFUSED 93.184.216.34:443'), {
          code: 'ECONNREFUSED',
        }),
      );

    expect(await fetcher.fetch('https://files.example.org/tor.pdf')).toMatchObject({
      kind: 'unreachable',
      reason: 'connect_failed',
    });
  });

  it('gives up at the total time limit', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC, { totalTimeoutMs: 50 });
    agent
      .get('https://files.example.org')
      .intercept({ path: '/slow' })
      .reply(200, PDF_BYTES)
      .delay(2000);

    expect(await fetcher.fetch('https://files.example.org/slow')).toMatchObject({
      kind: 'unreachable',
      reason: 'timeout',
    });
  });

  it('throws when the caller cancels, since a cancelled job has no outcome', async () => {
    const { agent, fetcher } = mockedFetcher(PUBLIC);
    agent
      .get('https://files.example.org')
      .intercept({ path: '/slow' })
      .reply(200, PDF_BYTES)
      .delay(2000);
    const controller = new AbortController();
    setTimeout(() => {
      controller.abort(new Error('worker shutting down'));
    }, 20);

    await expect(
      fetcher.fetch('https://files.example.org/slow', { signal: controller.signal }),
    ).rejects.toThrow('worker shutting down');
  });
});
