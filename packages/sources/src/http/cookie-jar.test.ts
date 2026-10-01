import { describe, expect, it } from 'vitest';

import { CookieJar } from './cookie-jar.js';

const at = (iso: string) => (): Date => new Date(iso);

describe('CookieJar', () => {
  it('sends a host-only session cookie back to the same host only', () => {
    const jar = new CookieJar(at('2026-09-24T00:00:00Z'));
    const home = new URL('https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=X');
    jar.store(home, ['JSESSIONID=abc123; Path=/; Secure; HttpOnly']);

    expect(jar.cookieHeader(new URL('https://selfservice.adb.org/OA_HTML/OA.jsp'))).toBe(
      'JSESSIONID=abc123',
    );
    expect(jar.cookieHeader(new URL('https://other.adb.org/'))).toBeUndefined();
    // Secure: never over plain HTTP.
    expect(jar.cookieHeader(new URL('http://selfservice.adb.org/OA_HTML/x'))).toBeUndefined();
  });

  it('shares a domain cookie with subdomains and refuses a foreign domain', () => {
    const jar = new CookieJar(at('2026-09-24T00:00:00Z'));
    const url = new URL('https://selfservice.adb.org/');
    jar.store(url, ['wide=1; Domain=.adb.org; Path=/', 'evil=1; Domain=example.com; Path=/']);

    expect(jar.cookieHeader(new URL('https://www.adb.org/'))).toBe('wide=1');
    expect(jar.size).toBe(1);
  });

  it('scopes by path, longest path first, and defaults to the request directory', () => {
    const jar = new CookieJar(at('2026-09-24T00:00:00Z'));
    jar.store(new URL('https://h.example/OA_HTML/OA.jsp'), ['a=1', 'b=2; Path=/']);

    expect(jar.cookieHeader(new URL('https://h.example/OA_HTML/page'))).toBe('a=1; b=2');
    expect(jar.cookieHeader(new URL('https://h.example/OA_HTMLX'))).toBe('b=2');
  });

  it('replaces by name and honours Max-Age over Expires', () => {
    let now = new Date('2026-09-24T00:00:00Z');
    const jar = new CookieJar(() => now);
    const url = new URL('https://h.example/');
    jar.store(url, ['s=old; Path=/']);
    jar.store(url, ['s=new; Path=/; Max-Age=60; Expires=Wed, 01 Jan 2020 00:00:00 GMT']);
    expect(jar.cookieHeader(url)).toBe('s=new');

    now = new Date('2026-09-24T00:02:00Z');
    expect(jar.cookieHeader(url)).toBeUndefined();
  });

  it('deletes a cookie the server expires', () => {
    const jar = new CookieJar(at('2026-09-24T00:00:00Z'));
    const url = new URL('https://h.example/');
    jar.store(url, ['s=1; Path=/']);
    jar.store(url, ['s=; Path=/; Max-Age=0']);
    expect(jar.cookieHeader(url)).toBeUndefined();
  });
});
