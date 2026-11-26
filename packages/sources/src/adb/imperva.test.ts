import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CookieJar } from '../http/cookie-jar.js';
import { HttpClient } from '../http/http-client.js';
import { ADB_RETRY_POLICY } from '../http/retry-policy.js';
import { AdbBrowserReader } from './browser-reader.js';
import { type ImpervaClearance, isImpervaChallenge } from './imperva.js';
import { CmsSession } from './session.js';

const ORIGIN = 'https://selfservice.adb.org';
const HOME = '/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE';
/** What Imperva serves in the CMS page's place (212 bytes, status 200). */
const CHECK = `<html><head><META NAME="robots" CONTENT="noindex,nofollow">
<script src="/_Incapsula_Resource?SWJIYLWA=5074a744e2e3d891814e9a2dace20bd4"></script>
<body></body></html>`;
const LISTING = `<form id="DefaultFormName" action="/OA_HTML/OA.jsp?page=/adb/CsrnSearchPG">
  <input type="hidden" name="_FORM" value="DefaultFormName"></form>`;
const CLEARANCE: ImpervaClearance = {
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0 Safari/537.36',
  cookies: [
    { name: 'visid_incap_3389395', value: 'visitor', domain: '.adb.org', path: '/' },
    { name: 'incap_ses_690_3389395', value: 'session', domain: '.adb.org', path: '/' },
  ],
};

let agent: MockAgent;
let clearances: number;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  clearances = 0;
});

afterEach(async () => {
  await agent.close();
});

function session(withBrowser: boolean): CmsSession {
  const jar = new CookieJar();
  const http = new HttpClient({
    upstream: 'adb',
    userAgent: 'PintellTest/1.0',
    timeoutMs: 5_000,
    retry: ADB_RETRY_POLICY,
    maxResponseBytes: 64_000,
    dispatcher: agent,
    cookieJar: jar,
    sleep: () => Promise.resolve(),
  });
  const unblocker = {
    clearance: (): Promise<ImpervaClearance> => {
      clearances += 1;
      return Promise.resolve(CLEARANCE);
    },
  };
  return new CmsSession(
    http,
    { maxFileBytes: 1024, fileTimeoutMs: 5_000 },
    withBrowser ? { unblocker, jar } : undefined,
  );
}

describe('Imperva on the CMS', () => {
  it('tells its check apart from a CMS page, which carries the same script at its end', () => {
    expect(isImpervaChallenge(CHECK)).toBe(true);
    expect(isImpervaChallenge(LISTING)).toBe(false);
    const appended = `${LISTING}<script src="/_Incapsula_Resource?SWJIYLWA=719d34d3"></script>`;
    expect(isImpervaChallenge(appended)).toBe(false);
    expect(isImpervaChallenge('<html><body>Incapsula incident ID: 1-2</body></html>')).toBe(true);
  });

  it('passes the check once in the browser and repeats the request with its cookies and agent', async () => {
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: HOME }).reply(200, CHECK);
    pool
      .intercept({
        path: HOME,
        headers: {
          cookie: 'visid_incap_3389395=visitor; incap_ses_690_3389395=session',
          'user-agent': CLEARANCE.userAgent,
        },
      })
      .reply(200, LISTING);
    const state = await session(true).get(ORIGIN + HOME, undefined);
    expect(state.document.$('form#DefaultFormName')).toHaveLength(1);
    expect(clearances).toBe(1);
  });

  it('says it was Imperva, not a page without a form, when no browser is configured', async () => {
    agent.get(ORIGIN).intercept({ path: HOME }).reply(200, CHECK);
    await expect(session(false).get(ORIGIN + HOME, undefined)).rejects.toThrow(
      'Imperva answered with its browser check (no browser configured)',
    );
  });

  it('gives up when the check comes back after the browser cleared it', async () => {
    agent.get(ORIGIN).intercept({ path: HOME }).reply(200, CHECK).times(2);
    await expect(session(true).get(ORIGIN + HOME, undefined)).rejects.toThrow(
      'Imperva answered with its browser check after a browser cleared it',
    );
    expect(clearances).toBe(1);
  });
});

describe('AdbBrowserReader.clearance', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pintell-imperva-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** A stand-in for the Python helper that answers `--cms-clearance` with `line`. */
  async function helper(line: string): Promise<AdbBrowserReader> {
    const script = join(dir, 'helper.mjs');
    await writeFile(
      script,
      `if (process.argv[2] !== '--cms-clearance') process.exit(2);
       console.error('chromium noise');
       console.log(${JSON.stringify(line)});`,
    );
    return new AdbBrowserReader({ scriptPath: script, python: process.execPath });
  }

  it('reads the cookies and agent the helper prints', async () => {
    const reader = await helper(`PINTELL_ADB_CLEARANCE:${JSON.stringify(CLEARANCE)}`);
    await expect(reader.clearance()).resolves.toEqual(CLEARANCE);
  });

  it('refuses cookies that are not Imperva’s or not for adb.org', async () => {
    const session = { name: 'JSESSIONID', value: 'oa', domain: 'selfservice.adb.org', path: '/' };
    const reader = await helper(
      `PINTELL_ADB_CLEARANCE:${JSON.stringify({ ...CLEARANCE, cookies: [session] })}`,
    );
    await expect(reader.clearance()).rejects.toThrow('invalid Imperva clearance');
  });
});
