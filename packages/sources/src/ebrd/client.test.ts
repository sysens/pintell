import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { EbrdClient } from './client.js';
import { resolveEbrdConfig } from './config.js';

const ORIGIN = 'https://ecepp.ebrd.com';
const fixture = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');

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

function client(): EbrdClient {
  return new EbrdClient(resolveEbrdConfig(), {
    dispatcher: agent,
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
  });
}

describe('EbrdClient', () => {
  it('reads the whole listing in one request', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/delta/noticeSearchResults.html' })
      .reply(200, fixture('listing.html'));

    const rows = await client().fetchListing();

    expect(rows).toHaveLength(3);
  });

  it('refuses a 200 page without the notice table instead of reporting no notices', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/delta/noticeSearchResults.html' })
      .reply(200, '<html><body>Scheduled maintenance</body></html>');

    await expect(client().fetchListing()).rejects.toBeInstanceOf(UpstreamParseError);
  });

  it('reads a notice page by its display id', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/delta/viewNotice.html?displayNoticeId=46391118' })
      .reply(200, fixture('detail.html'));

    expect((await client().fetchDetail('46391118')).country).toBe('Uzbekistan');
  });

  it('rejects a page that is not a notice, and an id that is not one', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/delta/viewNotice.html?displayNoticeId=1' })
      .reply(200, '<html><body>Please sign in</body></html>');

    await expect(client().fetchDetail('1')).rejects.toThrow(/not a notice page/u);
    await expect(client().fetchDetail('1&x=2')).rejects.toThrow(/not a notice id/u);
  });

  it('does not retry a 429, so the rate limiter is not provoked into a ban', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: '/delta/noticeSearchResults.html' })
      .reply(429, 'slow down');

    await expect(client().fetchListing()).rejects.toMatchObject({ status: 429 });
    expect(sleeps).toEqual([]);
  });

  it('paces notice pages a second apart', async () => {
    let now = 0;
    const pool = agent.get(ORIGIN);
    pool.intercept({ path: '/delta/noticeSearchResults.html' }).reply(200, fixture('listing.html'));
    pool
      .intercept({ path: '/delta/viewNotice.html?displayNoticeId=46391118' })
      .reply(200, fixture('detail.html'));
    const ebrd = new EbrdClient(resolveEbrdConfig(), {
      dispatcher: agent,
      clock: () => new Date(now),
      sleep: (ms) => {
        sleeps.push(ms);
        now += ms;
        return Promise.resolve();
      },
    });

    await ebrd.fetchListing();
    await ebrd.fetchDetail('46391118');

    expect(sleeps).toEqual([1000]);
  });
});
