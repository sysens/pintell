import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UpstreamParseError } from '../errors.js';
import { resolveWorldBankConfig } from './config.js';
import { type NoticePageResult, WorldBankNoticesClient } from './notices-client.js';

const ORIGIN = 'https://search.worldbank.org';
const PAGE_JSON = readFileSync(
  new URL('./__fixtures__/procnotices-page.json', import.meta.url),
  'utf8',
);

let agent: MockAgent;
let requested: URLSearchParams[];

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
  requested = [];
});

afterEach(async () => {
  await agent.close();
});

function client(maxOffset = 100_000): WorldBankNoticesClient {
  return new WorldBankNoticesClient(resolveWorldBankConfig({ maxOffset }), {
    dispatcher: agent,
    sleep: () => Promise.resolve(),
  });
}

/** Replies with `body(offset)` for each request, recording the query it was asked. */
function serve(body: (offset: number) => { status: number; data: string }, times = 1): void {
  agent
    .get(ORIGIN)
    .intercept({ path: (path) => path.startsWith('/api/v2/procnotices?') })
    .reply((request) => {
      const query = new URL(request.path, ORIGIN).searchParams;
      requested.push(query);
      const { status, data } = body(Number(query.get('os')));
      return { statusCode: status, data };
    })
    .times(times);
}

function records(offset: number, count: number, total: number): string {
  const procnotices = Array.from({ length: count }, (_, index) => ({
    id: `OP${String(offset + index).padStart(8, '0')}`,
  }));
  return JSON.stringify({ total: String(total), procnotices });
}

async function collect(pages: AsyncGenerator<NoticePageResult>): Promise<NoticePageResult[]> {
  const results: NoticePageResult[] = [];
  for await (const result of pages) {
    results.push(result);
  }
  return results;
}

describe('WorldBankNoticesClient.fetchPage', () => {
  it('asks for one page with its filters and reads records and total', async () => {
    serve(() => ({ status: 200, data: PAGE_JSON }));

    const page = await client().fetchPage({
      offset: 200,
      rows: 100,
      filters: { project_ctry_name: 'Uzbekistan', procurement_method_code: '' },
    });

    expect(Object.fromEntries(requested[0] ?? [])).toEqual({
      format: 'json',
      rows: '100',
      os: '200',
      project_ctry_name: 'Uzbekistan',
    });
    expect(page.total).toBe(2);
    expect(page.records.map((record) => record.id)).toEqual(['OP00458234', 'OP00459233']);
  });

  it('recovers a page whose notice bodies carry raw control characters', async () => {
    serve(() => ({
      status: 200,
      data: '{"total": 1, "procnotices": [{"id": "OP1", "notice_text": "a\tb"}]}',
    }));

    const page = await client().fetchPage({ offset: 0, rows: 100 });

    expect(page.records[0]?.notice_text).toBe('a\tb');
  });

  it('reports entries that are not records instead of dropping them silently', async () => {
    serve(() => ({ status: 200, data: '{"procnotices": [{"id": "OP1"}, "junk", null]}' }));

    const page = await client().fetchPage({ offset: 0, rows: 100 });

    expect(page.records).toHaveLength(1);
    expect(page.rejected).toEqual([
      { ref: 'row 1', reason: 'not a record' },
      { ref: 'row 2', reason: 'not a record' },
    ]);
  });

  it('treats a 200 carrying {"error": …} as the failure it is', async () => {
    serve(() => ({
      status: 200,
      data: '{"error": "Value must be between 0 and 100000. Parameter name: $skip"}',
    }));

    const page = client().fetchPage({ offset: 100_100, rows: 100 });

    await expect(page).rejects.toBeInstanceOf(UpstreamParseError);
    await expect(page).rejects.toThrow('$skip');
  });

  it('names the page when the body is not JSON', async () => {
    serve(() => ({ status: 200, data: '<html>maintenance</html>' }));

    await expect(client().fetchPage({ offset: 300, rows: 100 })).rejects.toMatchObject({
      kind: 'parse',
      context: 'offset 300',
    });
  });
});

describe('WorldBankNoticesClient.iteratePages', () => {
  it('stops once the upstream total is reached', async () => {
    serve(
      (offset) => ({ status: 200, data: records(offset, Math.min(100, 250 - offset), 250) }),
      3,
    );

    const results = await collect(client().iteratePages({ maxPages: 10, rows: 100 }));

    expect(results).toHaveLength(3);
    expect(requested.map((query) => query.get('os'))).toEqual(['0', '100', '200']);
  });

  it('steps over a failed page and keeps walking', async () => {
    serve(
      (offset) =>
        offset === 100
          ? { status: 400, data: 'bad' }
          : { status: 200, data: records(offset, 100, 1000) },
      3,
    );

    const results = await collect(client().iteratePages({ maxPages: 3, rows: 100 }));

    expect(results.map((result) => result.ok)).toEqual([true, false, true]);
    expect(results[1]).toMatchObject({ ok: false, offset: 100, error: { status: 400 } });
  });

  it('stops at an empty page and never walks past the offset cap', async () => {
    serve(() => ({ status: 200, data: '{"procnotices": []}' }));
    expect(await collect(client().iteratePages({ maxPages: 5, rows: 100 }))).toHaveLength(1);

    serve((offset) => ({ status: 200, data: records(offset, 100, 10_000) }), 2);
    const capped = await collect(client(100).iteratePages({ maxPages: 5, rows: 100 }));
    expect(capped).toHaveLength(2);
  });
});
