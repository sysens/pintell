import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ADB_IDENTITY } from '../adb/identity.js';
import { EBRD_IDENTITY } from '../ebrd/identity.js';
import { parseHtml } from '../html/dom.js';
import { WORLD_BANK_IDENTITY } from '../worldbank/identity.js';
import { BANK_IDENTITIES } from './identities.js';
import type { BankIdentity } from './identity.js';
import { DEFAULT_LOGO_CLIENT_CONFIG, LogoClient } from './logo-client.js';

/** Header markup as each bank served it on 2026-09-25, trimmed to the lines that matter. */
const PAGES = {
  worldbank: `<head><link rel="icon" type="image/png" href="/content/dam/wbr-redesign/logos/wbg-favicon.png"></head>`,
  adb: `<img id="CorpBrand" name="CorpBrand" src="/OA_MEDIA/ADBlogoR12.gif" title="Customized corporate branding image">`,
  ebrd: `<img src="/content/dam/ebrd_dxp/background-images/ebrd-regular.svg" alt="Header Main Logo" title="EBRD logo"/>
    <img src="/content/dam/ebrd_dxp/background-images/Vector.svg" alt="Header Mini Logo" title="EBRD logo"/>`,
};

function named(identity: BankIdentity, html: string): string | null {
  return identity.logo.find(parseHtml(html), identity.logo.pageUrl);
}

describe('bank identities', () => {
  it('finds each bank’s square mark in its own header markup', () => {
    expect(named(WORLD_BANK_IDENTITY, PAGES.worldbank)).toBe(
      'https://www.worldbank.org/content/dam/wbr-redesign/logos/wbg-favicon.png',
    );
    expect(named(ADB_IDENTITY, PAGES.adb)).toBe(
      'https://selfservice.adb.org/OA_MEDIA/ADBlogoR12.gif',
    );
    expect(named(EBRD_IDENTITY, PAGES.ebrd)).toBe(
      'https://www.ebrd.com/content/dam/ebrd_dxp/background-images/Vector.svg',
    );
  });

  it('names no logo for a page without one, or with only an inline image', () => {
    expect(named(ADB_IDENTITY, '<p>maintenance</p>')).toBeNull();
    expect(
      named(ADB_IDENTITY, '<img id="CorpBrand" src="data:image/gif;base64,R0lGOD">'),
    ).toBeNull();
  });

  it('declares one identity per source, under its own key', () => {
    for (const [source, identity] of Object.entries(BANK_IDENTITIES)) {
      expect(identity.source).toBe(source);
    }
  });
});

describe('LogoClient', () => {
  const ORIGIN = 'https://selfservice.adb.org';
  const GIF = Buffer.from('GIF89a/\u0000-\u0000', 'latin1');
  let agent: MockAgent;

  beforeEach(() => {
    agent = new MockAgent();
    agent.disableNetConnect();
  });

  afterEach(async () => {
    await agent.close();
  });

  const client = () =>
    new LogoClient(DEFAULT_LOGO_CLIENT_CONFIG, {
      dispatcher: agent,
      sleep: () => Promise.resolve(),
    });
  const page = () =>
    agent.get(ORIGIN).intercept({ path: '/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE' });
  const logo = () => agent.get(ORIGIN).intercept({ path: '/OA_MEDIA/ADBlogoR12.gif' });

  it('downloads the logo the page names', async () => {
    page().reply(200, PAGES.adb, { headers: { 'content-type': 'text/html' } });
    logo().reply(200, GIF, { headers: { 'content-type': 'image/gif' } });

    const fetched = await client().fetch(ADB_IDENTITY);

    expect(fetched).toMatchObject({ located: 'page', problem: null });
    expect(Buffer.from(fetched.file.bytes)).toEqual(GIF);
  });

  it('falls back to the declared address when the page cannot be read, and says why', async () => {
    page().reply(503, 'busy').times(3);
    logo().reply(200, GIF, { headers: { 'content-type': 'image/gif' } });

    const fetched = await client().fetch(ADB_IDENTITY);

    expect(fetched.located).toBe('fallback');
    expect(fetched.problem).toContain('503');
  });

  it('falls back when the page names a logo that is gone', async () => {
    page().reply(200, '<img id="CorpBrand" src="/OA_MEDIA/NewLogo.png">');
    agent.get(ORIGIN).intercept({ path: '/OA_MEDIA/NewLogo.png' }).reply(404, 'gone');
    logo().reply(200, GIF, { headers: { 'content-type': 'image/gif' } });

    const fetched = await client().fetch(ADB_IDENTITY);

    expect(fetched).toMatchObject({ located: 'fallback' });
    expect(fetched.problem).toContain('404');
  });
});
