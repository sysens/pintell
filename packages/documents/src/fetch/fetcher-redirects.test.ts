import { describe, expect, it } from 'vitest';

import { mockedFetcher, PDF_BYTES } from '../__fixtures__/http.js';

const HOSTS = {
  'public.example': ['93.184.216.34'],
  'mirror.example': ['198.41.0.4'],
  'internal.example': ['10.0.0.5'],
};

describe('DocumentFetcher — redirects', () => {
  it('refuses a redirect from a public host into private space (the legacy SSRF)', async () => {
    const { agent, fetcher, targets } = mockedFetcher(HOSTS);
    agent
      .get('https://public.example')
      .intercept({ path: '/tor.pdf' })
      .reply(302, '', { headers: { location: 'http://internal.example/admin' } });
    agent.get('http://internal.example').intercept({ path: '/admin' }).reply(200, 'secret');

    const outcome = await fetcher.fetch('https://public.example/tor.pdf');

    expect(outcome).toMatchObject({ kind: 'rejected', reason: 'forbidden_address' });
    expect(outcome.kind === 'rejected' ? outcome.detail : '').toContain(
      'redirect to http://internal.example/admin',
    );
    // The private host was never connected to.
    expect(targets.map((target) => target.hostname)).toEqual(['public.example']);
    expect(agent.pendingInterceptors()).toHaveLength(1);
  });

  it('refuses a redirect to a private IP literal', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    agent
      .get('https://public.example')
      .intercept({ path: '/x' })
      .reply(301, '', { headers: { location: 'http://169.254.169.254/latest/meta-data/' } });

    expect(await fetcher.fetch('https://public.example/x')).toMatchObject({
      kind: 'rejected',
      reason: 'forbidden_address',
    });
  });

  it('re-checks scheme and port on every hop', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    const pool = agent.get('https://public.example');
    pool
      .intercept({ path: '/ftp' })
      .reply(302, '', { headers: { location: 'ftp://public.example/tor.pdf' } });
    pool
      .intercept({ path: '/port' })
      .reply(307, '', { headers: { location: 'http://public.example:6379/' } });

    expect(await fetcher.fetch('https://public.example/ftp')).toMatchObject({
      kind: 'rejected',
      reason: 'unsupported_scheme',
    });
    expect(await fetcher.fetch('https://public.example/port')).toMatchObject({
      kind: 'rejected',
      reason: 'port_not_allowed',
    });
  });

  it('re-resolves on every hop, so a rebinding answer is caught', async () => {
    const { agent, fetcher } = mockedFetcher({
      'flip.example': (call) => (call === 1 ? ['93.184.216.34'] : ['127.0.0.1']),
    });
    agent
      .get('https://flip.example')
      .intercept({ path: '/a' })
      .reply(302, '', { headers: { location: '/b' } });

    expect(await fetcher.fetch('https://flip.example/a')).toMatchObject({
      kind: 'rejected',
      reason: 'forbidden_address',
    });
  });

  it('follows relative and cross-host redirects to public hosts, pinning each hop', async () => {
    const { agent, fetcher, targets, resolver } = mockedFetcher(HOSTS);
    agent
      .get('https://public.example')
      .intercept({ path: '/start' })
      .reply(302, '', { headers: { location: '/next' } });
    agent
      .get('https://public.example')
      .intercept({ path: '/next' })
      .reply(303, '', { headers: { location: 'https://mirror.example/tor.pdf' } });
    agent.get('https://mirror.example').intercept({ path: '/tor.pdf' }).reply(200, PDF_BYTES);

    const outcome = await fetcher.fetch('https://public.example/start');

    expect(outcome).toMatchObject({
      kind: 'ok',
      finalUrl: 'https://mirror.example/tor.pdf',
      format: 'pdf',
    });
    expect(targets.map((target) => target.address)).toEqual([
      '93.184.216.34',
      '93.184.216.34',
      '198.41.0.4',
    ]);
    expect(resolver.calls).toEqual(['public.example', 'public.example', 'mirror.example']);
  });

  it('stops after five redirects', async () => {
    const { agent, fetcher, targets } = mockedFetcher(HOSTS);
    agent
      .get('https://public.example')
      .intercept({ path: '/loop' })
      .reply(302, '', { headers: { location: '/loop' } })
      .persist();

    expect(await fetcher.fetch('https://public.example/loop')).toMatchObject({
      kind: 'rejected',
      reason: 'too_many_redirects',
    });
    expect(targets).toHaveLength(6);
  });

  it('reports a redirect without a Location header', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    agent.get('https://public.example').intercept({ path: '/broken' }).reply(302, '');

    expect(await fetcher.fetch('https://public.example/broken')).toMatchObject({
      kind: 'unreachable',
      reason: 'redirect_without_location',
      status: 302,
    });
  });
});

describe('DocumentFetcher — credentials across hops', () => {
  it('never forwards authorization or cookies to another host', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    const seen: Record<string, Record<string, string>> = {};
    const record = (key: string) => (headers: Record<string, string>) => {
      seen[key] = headers;
      return true;
    };
    agent
      .get('https://public.example')
      .intercept({ path: '/doc', headers: record('first') })
      .reply(302, '', {
        headers: {
          location: 'https://mirror.example/doc',
          'set-cookie': 'session=abc; Path=/; HttpOnly',
        },
      });
    agent
      .get('https://mirror.example')
      .intercept({ path: '/doc', headers: record('second') })
      .reply(200, PDF_BYTES);

    await fetcher.fetch('https://public.example/doc', {
      headers: { Authorization: 'Bearer token', Cookie: 'pref=1' },
    });

    expect(seen.first).toMatchObject({ authorization: 'Bearer token', cookie: 'pref=1' });
    expect(seen.second).toBeDefined();
    expect(seen.second).not.toHaveProperty('authorization');
    expect(seen.second).not.toHaveProperty('cookie');
  });

  it('replays a cookie to the origin that set it', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    let cookie: string | undefined;
    const pool = agent.get('https://public.example');
    pool.intercept({ path: '/login-free' }).reply(302, '', {
      headers: { location: '/file', 'set-cookie': 'download_warning=ok; Path=/' },
    });
    pool
      .intercept({
        path: '/file',
        headers: (headers) => {
          cookie = headers.cookie;
          return true;
        },
      })
      .reply(200, PDF_BYTES);

    expect((await fetcher.fetch('https://public.example/login-free')).kind).toBe('ok');
    expect(cookie).toBe('download_warning=ok');
  });

  it('does not let a caller override the transport headers', async () => {
    const { agent, fetcher } = mockedFetcher(HOSTS);
    let host: string | undefined;
    let encoding: string | undefined;
    agent
      .get('https://public.example')
      .intercept({
        path: '/doc',
        headers: (headers) => {
          host = headers.host;
          encoding = headers['accept-encoding'];
          return true;
        },
      })
      .reply(200, PDF_BYTES);

    await fetcher.fetch('https://public.example/doc', {
      headers: { Host: 'internal.example', 'Accept-Encoding': 'gzip' },
    });

    expect(host).not.toBe('internal.example');
    expect(encoding).toBe('identity');
  });
});
