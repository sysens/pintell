import { describe, expect, it } from 'vitest';

import { checkUrl, type Resolver, vetUrl } from './target.js';

function resolverOf(table: Readonly<Record<string, readonly string[]>>): Resolver {
  return (hostname) => {
    const addresses = table[hostname];
    if (addresses === undefined) {
      return Promise.reject(
        Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: 'ENOTFOUND' }),
      );
    }
    return Promise.resolve(
      addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
    );
  };
}

function parsed(raw: string): URL {
  const url = URL.parse(raw);
  if (url === null) {
    throw new Error(`bad test URL ${raw}`);
  }
  return url;
}

describe('checkUrl', () => {
  it.each([
    ['file:///etc/passwd', 'unsupported_scheme'],
    ['ftp://files.example.com/tor.pdf', 'unsupported_scheme'],
    ['gopher://example.com/', 'unsupported_scheme'],
    ['https://user:secret@example.com/tor.pdf', 'credentials_in_url'],
    ['https://example.com@evil.example/', 'credentials_in_url'],
    ['http://example.com:22/', 'port_not_allowed'],
    ['https://example.com:6379/', 'port_not_allowed'],
    ['not a url', 'invalid_url'],
  ])('refuses %s (%s)', (raw, reason) => {
    const result = checkUrl(raw);
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.outcome.reason).toBe(reason);
  });

  it.each([
    ['https://example.com/tor.pdf'],
    ['http://example.com/tor.pdf'],
    ['http://example.com:8080/tor.pdf'],
    ['https://example.com:8443/tor.pdf'],
  ])('accepts %s', (raw) => {
    expect(checkUrl(raw).ok).toBe(true);
  });
});

describe('vetUrl', () => {
  // These URLs come out of third-party notice text and are not trusted.
  it('refuses a name that resolves to the metadata endpoint', async () => {
    const result = await vetUrl(
      parsed('https://metadata.example.com/latest'),
      resolverOf({ 'metadata.example.com': ['169.254.169.254'] }),
    );
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.outcome.kind).toBe('rejected');
  });

  it('refuses loopback even behind a public-looking name', async () => {
    const result = await vetUrl(
      parsed('https://looks-public.example.com/x'),
      resolverOf({ 'looks-public.example.com': ['127.0.0.1'] }),
    );
    expect(result.ok ? null : result.outcome).toMatchObject({
      kind: 'rejected',
      reason: 'forbidden_address',
    });
  });

  it('refuses a name when any one of its addresses is private', async () => {
    const result = await vetUrl(
      parsed('https://mixed.example.com/'),
      resolverOf({ 'mixed.example.com': ['93.184.216.34', '10.0.0.7'] }),
    );
    expect(result.ok ? null : result.outcome).toMatchObject({
      kind: 'rejected',
      reason: 'forbidden_address',
    });
  });

  it('refuses private IP literals without resolving anything', async () => {
    const never: Resolver = () => Promise.reject(new Error('must not resolve'));
    for (const raw of [
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
      'http://2130706433/',
      'http://[::ffff:10.0.0.1]/',
    ]) {
      const result = await vetUrl(parsed(raw), never);
      expect(result.ok ? null : result.outcome).toMatchObject({
        kind: 'rejected',
        reason: 'forbidden_address',
      });
    }
  });

  it('pins the first vetted address of a public name', async () => {
    const result = await vetUrl(
      parsed('https://example.com/tor.pdf'),
      resolverOf({ 'example.com': ['93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'] }),
    );
    expect(result.ok ? result.target : null).toMatchObject({
      hostname: 'example.com',
      address: '93.184.216.34',
      family: 4,
    });
  });

  it('treats a failed lookup as unreachable, so it is retried', async () => {
    const result = await vetUrl(parsed('https://gone.example.com/'), resolverOf({}));
    expect(result.ok ? null : result.outcome).toMatchObject({
      kind: 'unreachable',
      reason: 'dns_failure',
    });
  });

  it('treats an empty answer as unreachable', async () => {
    const result = await vetUrl(
      parsed('https://empty.example.com/'),
      resolverOf({ 'empty.example.com': [] }),
    );
    expect(result.ok ? null : result.outcome).toMatchObject({
      kind: 'unreachable',
      reason: 'dns_failure',
    });
  });
});
