import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AiibClient } from './client.js';
import { resolveAiibConfig } from './config.js';

const ORIGIN = 'https://www.aiib.org';
const PATH = '/en/opportunities/business/project-procurement/_common/ppo-data-all.js';
const DATA =
  'var ppoData = [{id:"Sep 25, 2026",cd:"",mb:"Uzbekistan",pj:"Water",ds:"Works",cr:"",sd:"",pc:"",st:"Water",ct:"Notices",tp:"Request for Bids",dc:"/en/file.pdf"}];';

let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
});

afterEach(async () => {
  await agent.close();
});

describe('AiibClient', () => {
  it('parses a changed register and retains its validators', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: PATH })
      .reply(200, DATA, {
        headers: { etag: '"v1"', 'last-modified': 'Mon, 28 Sep 2026 12:00:00 GMT' },
      });
    const result = await new AiibClient(resolveAiibConfig(), { dispatcher: agent }).fetchListing();
    expect(result).toMatchObject({
      status: 'modified',
      etag: '"v1"',
      lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
    });
    expect(result.status === 'modified' && result.rows).toHaveLength(1);
  });

  it('sends the prior Last-Modified value and treats 304 as no changed data', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: PATH, headers: { 'if-modified-since': 'Mon, 28 Sep 2026 12:00:00 GMT' } })
      .reply(304, '', {
        headers: { etag: '"v1"', 'last-modified': 'Mon, 28 Sep 2026 12:00:00 GMT' },
      });
    await expect(
      new AiibClient(resolveAiibConfig(), { dispatcher: agent }).fetchListing({
        etag: '"v1"',
        lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
      }),
    ).resolves.toEqual({
      status: 'not_modified',
      etag: '"v1"',
      lastModified: 'Mon, 28 Sep 2026 12:00:00 GMT',
    });
  });

  it('falls back to ETag when AIIB omits Last-Modified', async () => {
    agent
      .get(ORIGIN)
      .intercept({ path: PATH, headers: { 'if-none-match': '"v1"' } })
      .reply(304, '', { headers: { etag: '"v1"' } });
    await expect(
      new AiibClient(resolveAiibConfig(), { dispatcher: agent }).fetchListing({ etag: '"v1"' }),
    ).resolves.toEqual({ status: 'not_modified', etag: '"v1"', lastModified: null });
  });
});
