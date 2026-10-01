import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveStaffPageConfig } from './config.js';
import { StaffPageClient } from './staff-client.js';
import { parseStaffPage, staffPageUrl } from './staff-page.js';

const BASE = 'https://blogs.worldbank.org/en/team';
const ORIGIN = 'https://blogs.worldbank.org';
const PAGE = readFileSync(new URL('./__fixtures__/staff-page.html', import.meta.url), 'utf8');

describe('staffPageUrl', () => {
  it("keys the path on the first name's initial", () => {
    // Koji Nishida lives under /k/, not /n/ — /n/koji-nishida is a 404 on the live site.
    expect(staffPageUrl('Koji Nishida', BASE)).toBe(`${BASE}/k/koji-nishida`);
  });

  it('drops middle names and folds accents', () => {
    expect(staffPageUrl('Solene Marie Paule Rougeaux', BASE)).toBe(`${BASE}/s/solene-rougeaux`);
    expect(staffPageUrl('Solène Rougeaux', BASE)).toBe(`${BASE}/s/solene-rougeaux`);
  });

  it('forms no URL for a single name', () => {
    expect(staffPageUrl('Madonna', BASE)).toBeNull();
    expect(staffPageUrl('', BASE)).toBeNull();
    expect(staffPageUrl('J. Smith', BASE)).toBeNull();
  });
});

describe('parseStaffPage', () => {
  it('reads the title the Bank gives them, the biography and the portrait', () => {
    const page = parseStaffPage(PAGE, 'Mohini Kak');
    expect(page.title).toBe('Senior Health Specialist');
    expect(page.bio).toContain('maternal and child nutrition');
    expect(page.photoUrl.startsWith('https://s7d1.scene7.com/')).toBe(true);
  });

  it('keeps the footer out of the biography', () => {
    // Observed live: without this the bio ran on into "More Posts By Mohini Legal Privacy Notice…".
    const { bio } = parseStaffPage(PAGE, 'Mohini Kak');
    for (const leak of ['More Posts By', 'Privacy Notice', 'All Rights Reserved']) {
      expect(bio).not.toContain(leak);
    }
    expect(bio.endsWith('South Asia.')).toBe(true);
  });

  it('does not mistake page furniture for the portrait', () => {
    expect(parseStaffPage(PAGE, 'Mohini Kak').photoUrl).not.toContain('logo');
  });

  it('reports no biography when the page has none', () => {
    expect(parseStaffPage('<html><title>X | Y</title><body>hi</body></html>', 'X Y').bio).toBe('');
  });
});

describe('StaffPageClient.lookup', () => {
  let agent: MockAgent;

  beforeEach(() => {
    agent = new MockAgent();
    agent.disableNetConnect();
  });

  afterEach(async () => {
    await agent.close();
  });

  const client = (): StaffPageClient =>
    new StaffPageClient(resolveStaffPageConfig(), {
      dispatcher: agent,
      sleep: () => Promise.resolve(),
    });

  it('returns the published page', async () => {
    agent.get(ORIGIN).intercept({ path: '/en/team/m/mohini-kak' }).reply(200, PAGE);

    const lookup = await client().lookup('Mohini Kak');

    expect(lookup).toMatchObject({ status: 'found', title: 'Senior Health Specialist' });
  });

  it('treats staff who do not blog as a normal outcome, with the URL tried', async () => {
    agent.get(ORIGIN).intercept({ path: '/en/team/m/mohini-kak' }).reply(404, 'not found');

    expect(await client().lookup('Mohini Kak')).toEqual({
      status: 'not_found',
      url: `${BASE}/m/mohini-kak`,
    });
  });

  it('keeps an outage apart from "not found", so the person is asked again later', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/en/team/m/mohini-kak' })
      .replyWithError(new Error('connection refused'))
      .times(3);

    const lookup = await client().lookup('Mohini Kak');

    expect(lookup.status).toBe('failed');
  });

  it('makes no request for a name that forms no URL', async () => {
    expect(await client().lookup('Madonna')).toEqual({ status: 'no_url' });
  });
});
