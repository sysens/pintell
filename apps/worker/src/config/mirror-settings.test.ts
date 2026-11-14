import { ensureError } from '@pintell/contracts';
import { EnvValidationError } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { loadWorkerEnv, workerSettings } from './env.js';

const REQUIRED = {
  DATABASE_URL: 'postgres://pintell:secret@localhost:5432/pintell',
  REDIS_URL: 'redis://localhost:6379',
  PERMIFY_ENDPOINT: 'localhost:3478',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_BUCKET: 'pintell-documents',
  S3_ACCESS_KEY_ID: 'pintell',
  S3_SECRET_ACCESS_KEY: 'pintell-dev-secret',
  WORKER_QUEUES: 'ingest,mirror',
};

const CONNECTION = {
  IFI_BASE_URL: 'https://ifi.example.com',
  IFI_CLIENT_ID: 'pintell',
  IFI_CLIENT_KEYS: JSON.stringify({
    signingKey: { kty: 'OKP', crv: 'Ed25519', x: 'eA', d: 'ZA' },
    encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
  }),
};

function issuesOf(source: Record<string, string>): string[] {
  try {
    loadWorkerEnv(source);
  } catch (caught) {
    const error = ensureError(caught);
    if (error instanceof EnvValidationError) {
      return error.issues.map((issue) => issue.variable);
    }
    throw error;
  }
  return [];
}

describe('mirror settings', () => {
  it('ships off, with Pintell ingesting as before', () => {
    const settings = workerSettings(loadWorkerEnv(REQUIRED));
    expect(settings.features).toMatchObject({ ingest: true, mirror: 'off' });
    expect(settings.mirror).toEqual({
      mode: 'off',
      connection: null,
      batchLimit: 200,
      seedPageLimit: 50,
      runBudgetMs: 90_000,
      eagerBytesLimit: 25,
      seedSince: null,
    });
  });

  it('runs shadow beside the old ingest', () => {
    const settings = workerSettings(
      loadWorkerEnv({
        ...REQUIRED,
        ...CONNECTION,
        MIRROR_MODE: 'shadow',
        MIRROR_BATCH_LIMIT: '50',
      }),
    );
    expect(settings.features).toMatchObject({ ingest: true, mirror: 'shadow' });
    expect(settings.mirror).toMatchObject({
      mode: 'shadow',
      batchLimit: 50,
      connection: { baseUrl: 'https://ifi.example.com', clientId: 'pintell' },
    });
  });

  it('refuses to boot in write mode while the old ingest is on', () => {
    expect(issuesOf({ ...REQUIRED, ...CONNECTION, MIRROR_MODE: 'write' })).toEqual([
      'INGEST_ENABLED',
    ]);
    const settings = workerSettings(
      loadWorkerEnv({ ...REQUIRED, ...CONNECTION, MIRROR_MODE: 'write', INGEST_ENABLED: 'false' }),
    );
    expect(settings.features).toMatchObject({ ingest: false, mirror: 'write' });
  });

  it('starts the first re-seed from MIRROR_SEED_SINCE', () => {
    const settings = workerSettings(
      loadWorkerEnv({ ...REQUIRED, MIRROR_SEED_SINCE: '2026-10-20' }),
    );
    expect(settings.mirror.seedSince?.toISOString()).toBe('2026-10-20T00:00:00.000Z');
    expect(issuesOf({ ...REQUIRED, MIRROR_SEED_SINCE: 'last week' })).toEqual([
      'MIRROR_SEED_SINCE',
    ]);
  });

  it('needs the connection once a mode is on, and bounds the limits', () => {
    expect(issuesOf({ ...REQUIRED, MIRROR_MODE: 'shadow' }).sort()).toEqual([
      'IFI_BASE_URL',
      'IFI_CLIENT_ID',
      'IFI_CLIENT_KEYS',
    ]);
    expect(
      issuesOf({ ...REQUIRED, MIRROR_BATCH_LIMIT: '501', MIRROR_RUN_BUDGET_SECONDS: '5' }).sort(),
    ).toEqual(['MIRROR_BATCH_LIMIT', 'MIRROR_RUN_BUDGET_SECONDS']);
  });

  it('retimes the fallback pull on its own offset', () => {
    const { tunables } = workerSettings(
      loadWorkerEnv({ ...REQUIRED, MIRROR_INTERVAL_MINUTES: '5' }),
    );
    expect(tunables.schedules.get('mirror-pull')).toEqual({
      pattern: '1,6,11,16,21,26,31,36,41,46,51,56 * * * *',
    });
  });
});
