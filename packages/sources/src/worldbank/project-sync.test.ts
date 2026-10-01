import { readFileSync } from 'node:fs';

import { MockAgent } from 'undici';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveWorldBankProjectsConfig } from './config.js';
import { syncProject } from './project-sync.js';
import { WorldBankProjectsClient } from './projects-client.js';

const ORIGIN = 'https://search.worldbank.org';
const NOW = new Date('2026-09-24T12:00:00Z');
const PROJECT_JSON = readFileSync(new URL('./__fixtures__/project.json', import.meta.url), 'utf8');
const PROJECT_V3_JSON = readFileSync(
  new URL('./__fixtures__/project-v3.json', import.meta.url),
  'utf8',
);
const DOCUMENTS_JSON = readFileSync(
  new URL('./__fixtures__/documents.json', import.meta.url),
  'utf8',
);

let agent: MockAgent;

beforeEach(() => {
  agent = new MockAgent();
  agent.disableNetConnect();
});

afterEach(async () => {
  await agent.close();
});

function serve(prefix: string, status: number, data: string, times = 1): void {
  agent
    .get(ORIGIN)
    .intercept({ path: (path) => path.startsWith(prefix) })
    .reply(status, data)
    .times(times);
}

function run(previousErrorCount = 0, documentsRows = 100) {
  const config = resolveWorldBankProjectsConfig({ documentsRows });
  const client = new WorldBankProjectsClient(config, {
    dispatcher: agent,
    sleep: () => Promise.resolve(),
  });
  return syncProject(client, 'P167598', { ...config, previousErrorCount, now: NOW });
}

describe('syncProject', () => {
  it('mirrors the profile, its documents and its ESRS', async () => {
    serve('/api/v2/projects', 200, PROJECT_JSON);
    serve('/api/v3/wds', 200, DOCUMENTS_JSON);

    const result = await run();

    expect(result?.project?.name).toBe('Primary Health Care Quality Improvement Program');
    expect(result?.documents).toHaveLength(2);
    expect(result?.esrs?.reportNo).toBe('ESRSA02670');
    expect(result).toMatchObject({ failure: null, documentsTruncated: false });
    expect(result?.attempt).toEqual({
      attemptedAt: NOW,
      errorCount: 0,
      nextRetryAt: null,
      lastError: '',
    });
  });

  it('records an upstream failure instead of raising, and arms the backoff', async () => {
    serve('/api/v2/projects', 503, 'busy', 4);

    const result = await run();

    expect(result?.failure).toContain('503');
    expect(result?.documents).toBeNull();
    expect(result?.attempt.errorCount).toBe(1);
    expect(result?.attempt.nextRetryAt).not.toBeNull();
  });

  it('widens the backoff with each consecutive failure', async () => {
    serve('/api/v2/projects', 503, 'busy', 8);

    const first = await run(0);
    const second = await run(first?.attempt.errorCount ?? 0);

    const wait = (result: typeof first): number =>
      (result?.attempt.nextRetryAt?.getTime() ?? 0) - NOW.getTime();
    expect(second?.attempt.errorCount).toBe(2);
    expect(wait(second)).toBeGreaterThan(wait(first));
  });

  it('counts a project neither API version knows as a failure, so it is not asked every cycle', async () => {
    serve('/api/v2/projects', 200, '{"projects": {}, "total": "0"}');
    serve('/api/v3/projects', 200, '{"projects": {}, "total": 0}');
    serve('/api/v3/wds', 200, '{"documents": {}, "total": "0"}');

    const result = await run();

    expect(result?.project).toBeNull();
    expect(result?.failure).toBe('no project returned upstream');
    expect(result?.attempt.errorCount).toBe(1);
  });

  it('asks v3 for a project v2 no longer carries', async () => {
    serve('/api/v2/projects', 200, '{"projects": {}, "total": "0"}');
    serve('/api/v3/projects', 200, PROJECT_V3_JSON);
    serve('/api/v3/wds', 200, '{"documents": {}, "total": "0"}');

    const result = await run();

    expect(result?.failure).toBeNull();
    expect(result?.project?.sectorKeys).toContain('finance');
  });

  it('arms the backoff when only the documents failed, keeping the metadata', async () => {
    serve('/api/v2/projects', 200, PROJECT_JSON);
    serve('/api/v3/wds', 500, 'error', 4);

    const result = await run();

    expect(result?.project?.name).toBe('Primary Health Care Quality Improvement Program');
    expect(result?.failure).toMatch(/^documents: /u);
    expect(result?.attempt.errorCount).toBe(1);
  });

  it('pages through documents instead of stopping at the first hundred', async () => {
    const asked: string[] = [];
    serve('/api/v2/projects', 200, PROJECT_JSON);
    agent
      .get(ORIGIN)
      .intercept({ path: (path) => path.startsWith('/api/v3/wds') })
      .reply((request) => {
        const offset = new URL(request.path, ORIGIN).searchParams.get('os') ?? '';
        asked.push(offset);
        const guid = `doc-${offset}`;
        return {
          statusCode: 200,
          data: JSON.stringify({ total: 2, documents: { [guid]: { guid } } }),
        };
      })
      .times(2);

    const result = await run(0, 1);

    expect(asked).toEqual(['0', '1']);
    expect(result?.documents?.map((doc) => doc.guid)).toEqual(['doc-0', 'doc-1']);
  });

  it('does nothing for a blank project id', async () => {
    const config = resolveWorldBankProjectsConfig();
    const client = new WorldBankProjectsClient(config, { dispatcher: agent });
    expect(
      await syncProject(client, '  ', { ...config, previousErrorCount: 0, now: NOW }),
    ).toBeNull();
  });
});
