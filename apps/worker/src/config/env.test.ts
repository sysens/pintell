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
  WORKER_QUEUES: 'ingest,notify',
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

describe('worker env', () => {
  it('enables Webshare only when configured and validates rotation limits', () => {
    expect(workerSettings(loadWorkerEnv(REQUIRED)).proxy).toBeUndefined();
    const settings = workerSettings(
      loadWorkerEnv({ ...REQUIRED, WEBSHARE_API_KEY: 'test-token', WEBSHARE_MAX_ATTEMPTS: '3' }),
    );
    expect(settings.proxy).toMatchObject({
      webshare: { apiKey: 'test-token' },
      decodo: undefined,
      maxAttempts: 3,
      cooldownMs: 300000,
    });
    expect(issuesOf({ ...REQUIRED, WEBSHARE_MAX_ATTEMPTS: '0' })).toEqual([
      'WEBSHARE_MAX_ATTEMPTS',
    ]);
  });

  it('adds the Decodo gateway to the pool, alone or beside Webshare', () => {
    const decodo = { DECODO_USERNAME: 'user', DECODO_PASSWORD: 'secret', DECODO_IP_COUNT: '100' };
    expect(workerSettings(loadWorkerEnv({ ...REQUIRED, ...decodo })).proxy).toMatchObject({
      webshare: undefined,
      decodo: { host: 'dc.decodo.com', firstPort: 10001, count: 100, username: 'user' },
      maxAttempts: 10,
    });
    const both = workerSettings(
      loadWorkerEnv({ ...REQUIRED, ...decodo, WEBSHARE_API_KEY: 'test-token' }),
    ).proxy;
    expect(both?.webshare).toEqual({ apiKey: 'test-token', filePath: undefined });
    expect(both?.decodo?.count).toBe(100);
    expect(issuesOf({ ...REQUIRED, DECODO_USERNAME: 'user', DECODO_PASSWORD: 'secret' })).toEqual([
      'DECODO_IP_COUNT',
    ]);
    expect(issuesOf({ ...REQUIRED, DECODO_IP_COUNT: '100' })).toEqual([
      'DECODO_USERNAME',
      'DECODO_PASSWORD',
    ]);
  });

  it('passes the people-data gateway token to the settings only when one is set', () => {
    expect(workerSettings(loadWorkerEnv(REQUIRED)).tregToken).toBeUndefined();
    expect(workerSettings(loadWorkerEnv({ ...REQUIRED, TREG_TOKEN: 'team-token' })).tregToken).toBe(
      'team-token',
    );
    // A compose file passes an unset variable as a blank one.
    expect(
      workerSettings(loadWorkerEnv({ ...REQUIRED, TREG_TOKEN: '' })).tregToken,
    ).toBeUndefined();
  });

  it('passes ECEPP credentials and Webshare settings from a compose environment', () => {
    const settings = workerSettings(
      loadWorkerEnv({
        ...REQUIRED,
        EBRD_EMAIL: 'supplier@example.com',
        EBRD_PASSWORD: 'supplier-password',
        WEBSHARE_API_KEY: 'webshare-api-token',
        WEBSHARE_MAX_ATTEMPTS: '4',
      }),
    );
    expect(settings.ebrdCredentials).toEqual({
      email: 'supplier@example.com',
      password: 'supplier-password',
    });
    expect(settings.proxy).toMatchObject({
      webshare: { apiKey: 'webshare-api-token' },
      maxAttempts: 4,
    });
    expect(
      workerSettings(loadWorkerEnv({ ...REQUIRED, EBRD_EMAIL: ' ', EBRD_PASSWORD: '' }))
        .ebrdCredentials,
    ).toBeUndefined();
    expect(issuesOf({ ...REQUIRED, EBRD_EMAIL: 'supplier@example.com' })).toEqual(['EBRD_EMAIL']);
  });
  it('passes the ECEPP OTP mailbox only alongside the account credentials', () => {
    const account = { EBRD_EMAIL: 'supplier@example.com', EBRD_PASSWORD: 'supplier-password' };
    const settings = workerSettings(
      loadWorkerEnv({
        ...REQUIRED,
        ...account,
        EBRD_OTP_GMAIL_USER: 'mailbox@example.com',
        EBRD_OTP_GMAIL_APP_PASSWORD: 'app-password',
      }),
    );
    expect(settings.ebrdOtp).toEqual({
      user: 'mailbox@example.com',
      appPassword: 'app-password',
    });
    expect(workerSettings(loadWorkerEnv(REQUIRED)).ebrdOtp).toBeUndefined();
    expect(
      workerSettings(
        loadWorkerEnv({
          ...REQUIRED,
          ...account,
          EBRD_OTP_GMAIL_USER: '',
          EBRD_OTP_GMAIL_APP_PASSWORD: '',
        }),
      ).ebrdOtp,
    ).toBeUndefined();
    expect(
      issuesOf({ ...REQUIRED, ...account, EBRD_OTP_GMAIL_USER: 'mailbox@example.com' }),
    ).toEqual(['EBRD_OTP_GMAIL_USER']);
    expect(
      issuesOf({
        ...REQUIRED,
        EBRD_OTP_GMAIL_USER: 'mailbox@example.com',
        EBRD_OTP_GMAIL_APP_PASSWORD: 'app-password',
      }),
    ).toEqual(['EBRD_OTP_GMAIL_USER']);
  });
  it('applies the documented defaults: paid paths off, focus on cis_plus, port 9464', () => {
    const settings = workerSettings(loadWorkerEnv(REQUIRED));
    expect(settings.queues).toEqual(['ingest', 'notify']);
    expect(settings.healthPort).toBe(9464);
    expect(settings.release).toBe('unknown');
    expect(settings.adbBrowser).toEqual({ enabled: true, cmsClearance: true, python: 'python' });
    expect(settings.features).toEqual({
      schedules: true,
      initialSync: true,
      ingestFocusOnly: true,
      focusCountryGroup: 'cis_plus',
      adbSync: true,
      ebrdSync: true,
      ebrdFiles: false,
      aiibSync: true,
      backfill: true,
      harvest: true,
      aiClassify: false,
      enrichmentAi: false,
      extraction: false,
      rfpInTorCompliance: true,
      indexing: false,
      radar: true,
      ingest: true,
      mirror: 'off',
    });
  });

  it('reads flags, the release and the search provider', () => {
    const env = loadWorkerEnv({
      ...REQUIRED,
      RELEASE: 'deadbeef',
      AI_CLASSIFY_ENABLED: 'true',
      ENRICHMENT_AI_ENABLED: 'on',
      ADB_SYNC_ENABLED: 'false',
      ADB_BROWSER_ENABLED: 'false',
      ADB_CMS_BROWSER_ENABLED: 'false',
      ADB_BROWSER_PYTHON: 'python3',
      FOCUS_COUNTRY_GROUP: 'CIS_PLUS',
      AI_SEARCH_PROVIDER: 'anthropic',
    });
    const settings = workerSettings(env);
    expect(settings.release).toBe('deadbeef');
    expect(settings.features.aiClassify).toBe(true);
    expect(settings.features.enrichmentAi).toBe(true);
    expect(settings.features.adbSync).toBe(false);
    expect(settings.adbBrowser).toEqual({ enabled: false, cmsClearance: false, python: 'python3' });
    expect(settings.features.focusCountryGroup).toBe('cis_plus');
    expect(env.AI_SEARCH_PROVIDER).toBe('anthropic');
  });

  it('requires WORKER_QUEUES and validates each name against the queue list', () => {
    const withoutQueues = Object.fromEntries(
      Object.entries(REQUIRED).filter(([name]) => name !== 'WORKER_QUEUES'),
    );
    expect(issuesOf(withoutQueues)).toEqual(['WORKER_QUEUES']);
    expect(issuesOf({ ...REQUIRED, WORKER_QUEUES: 'ingest,mail' })).toEqual(['WORKER_QUEUES.1']);
    expect(issuesOf({ ...REQUIRED, WORKER_QUEUES: 'ingest,ingest' })).toEqual(['WORKER_QUEUES']);
  });

  it('names every invalid variable at once', () => {
    const issues = issuesOf({
      ...REQUIRED,
      WORKER_HEALTH_PORT: '70000',
      AI_SEARCH_PROVIDER: 'bing',
    });
    expect(issues.sort()).toEqual(['AI_SEARCH_PROVIDER', 'WORKER_HEALTH_PORT']);
  });

  it('refuses half a Telegram configuration only at client construction, not in env', () => {
    expect(issuesOf({ ...REQUIRED, TELEGRAM_CHANNEL_ID: '@pintell_ops' })).toEqual([]);
  });

  it('tunes nothing by default: every knob falls back to the shipped value', () => {
    const { tunables } = workerSettings(loadWorkerEnv(REQUIRED));
    expect(tunables.schedules.size).toBe(0);
    expect(tunables.worldBank).toEqual({});
    expect(tunables.adb).toEqual({});
    expect(tunables.projects).toEqual({});
    expect(tunables.harvest).toEqual({
      maxBytes: undefined,
      perHostDelayMs: undefined,
      timeoutMs: undefined,
      retry: { baseMinutes: 120, maxDays: 3 },
      projectDocuments: false,
      storageMaxBytes: 20 * 1024 ** 3,
    });
  });

  it('retimes schedules on their own offsets and sets batch sizes and caps', () => {
    const { tunables } = workerSettings(
      loadWorkerEnv({
        ...REQUIRED,
        ADB_SYNC_INTERVAL_MINUTES: '120',
        ENRICHMENT_INTERVAL_MINUTES: '30',
        HARVEST_BATCH_SIZE: '25',
        ENRICH_BATCH_SIZE: '5',
        SYNC_ROWS_PER_PAGE: '250',
        HARVEST_MAX_BYTES: '10485760',
        HARVEST_PER_HOST_DELAY_MS: '3000',
      }),
    );
    expect(tunables.schedules.get('sync-adb')).toEqual({ pattern: '2 */2 * * *' });
    expect(tunables.schedules.get('classify')).toEqual({ pattern: '1,31 * * * *' });
    expect(tunables.schedules.get('enrich-team-leads')).toEqual({
      pattern: '9,39 * * * *',
      sizes: { limit: 5 },
    });
    expect(tunables.schedules.get('discover-links')).toEqual({ sizes: { fetchLimit: 25 } });
    expect(tunables.worldBank).toEqual({ rowsPerPage: 250 });
    expect(tunables.harvest.maxBytes).toBe(10_485_760);
    expect(tunables.harvest.perHostDelayMs).toBe(3000);
  });

  it('refuses a cadence off the cron grid and a batch the job cannot take', () => {
    expect(
      issuesOf({ ...REQUIRED, SYNC_INTERVAL_MINUTES: '45', CLASSIFY_BATCH_SIZE: '501' }).sort(),
    ).toEqual(['CLASSIFY_BATCH_SIZE', 'SYNC_INTERVAL_MINUTES']);
    expect(issuesOf({ ...REQUIRED, INITIAL_SYNC_ENABLED: 'maybe' })).toEqual([
      'INITIAL_SYNC_ENABLED',
    ]);
  });
});
