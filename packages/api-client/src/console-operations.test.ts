import { describe, expect, it } from 'vitest';

import { jsonResponse, recordingFetch } from './__fixtures__/http.js';
import { createApiClient } from './client.js';

describe('console operations', () => {
  it('follows a queued job by queue and id, validating its summary', async () => {
    const job = {
      id: 'job 1',
      queue: 'maintenance',
      name: 'prune-out-of-scope',
      state: 'completed',
      attemptsMade: 1,
      result: { dryRun: true, outOfScope: 2 },
      failedReason: null,
      createdAt: '2026-09-24T10:00:00.000Z',
      finishedAt: '2026-09-24T10:00:05.000Z',
    };
    const { fetch, requests } = recordingFetch(() => jsonResponse(job));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    await expect(client.console.job('maintenance', 'job 1')).resolves.toEqual(job);
    expect(requests[0]?.url).toBe('https://api.pintell.test/v1/console/jobs/maintenance/job%201');
  });

  it('posts an applied prune with the dry run it follows', async () => {
    const { fetch, requests } = recordingFetch(() =>
      jsonResponse({ jobId: 'job-2', queue: 'maintenance' }, { status: 202 }),
    );
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    await client.console.actions.prune({ apply: true, keepBlobs: true, dryRunJobId: 'job 1' });
    expect(requests[0]).toMatchObject({
      url: 'https://api.pintell.test/v1/console/actions/prune',
      method: 'POST',
    });
    expect(requests[0]?.body).toBe(
      JSON.stringify({ apply: true, keepBlobs: true, dryRunJobId: 'job 1' }),
    );
  });

  it('reads the IFI Aggregator mirror status, validating it', async () => {
    const status = {
      mode: 'shadow',
      cursorMode: 'shadow',
      appliedSeq: '120',
      announcedSeq: '121',
      caughtUpAt: '2026-10-25T09:58:30.000Z',
      lagSeconds: 90,
      seeding: null,
      lastRun: null,
      discrepancies: { total: 0, byField: [], samples: [] },
    };
    const { fetch, requests } = recordingFetch(() => jsonResponse(status));
    const client = createApiClient({ baseUrl: 'https://api.pintell.test', fetch });

    await expect(client.console.mirror()).resolves.toEqual(status);
    expect(requests[0]?.url).toBe('https://api.pintell.test/v1/console/mirror');
  });
});
