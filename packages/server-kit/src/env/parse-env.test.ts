import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { envList } from './fields.js';
import {
  clerkEnv,
  coreEnv,
  databaseEnv,
  permifyEnv,
  redisEnv,
  sentryEnv,
  storageEnv,
  telegramEnv,
} from './fragments.js';
import { EnvValidationError, normaliseEnv, parseEnv } from './parse-env.js';

const apiEnv = z.object({
  ...coreEnv.shape,
  ...databaseEnv.shape,
  ...redisEnv.shape,
  ...clerkEnv.shape,
  ...permifyEnv.shape,
});

const VALID = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://pintell:secret@db:5432/pintell',
  REDIS_URL: 'rediss://cache:6380',
  CLERK_SECRET_KEY: 'sk_live_abc123',
  CLERK_PUBLISHABLE_KEY: 'pk_live_Y2xlcmsuZXhhbXBsZS5jb20k',
  CLERK_WEBHOOK_SIGNING_SECRET: 'whsec_c2VjcmV0',
  CLERK_AUTHORIZED_PARTIES: 'https://pintell.uz, https://console.pintell.uz',
  PERMIFY_ENDPOINT: 'permify:3478',
};

function issuesOf(run: () => void): EnvValidationError {
  try {
    run();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return error;
    }
    throw error;
  }
  throw new Error('Expected an EnvValidationError');
}

describe('parseEnv', () => {
  it('returns typed values with defaults applied', () => {
    const env = parseEnv(apiEnv, VALID);
    expect(env).toMatchObject({
      NODE_ENV: 'production',
      LOG_LEVEL: 'info',
      SERVICE_NAME: 'pintell',
      DATABASE_POOL_MAX: 10,
      CLERK_AUTHORIZED_PARTIES: ['https://pintell.uz', 'https://console.pintell.uz'],
      PERMIFY_TENANT: 't1',
      PERMIFY_INSECURE: false,
      PERMIFY_TIMEOUT_MS: 5000,
      PLATFORM_SUPER_ADMIN_EMAILS: [],
    });
  });

  it('treats blank values as unset and trims the rest', () => {
    const env = parseEnv(apiEnv, {
      ...VALID,
      LOG_LEVEL: '   ',
      DATABASE_POOL_MAX: ' 25 ',
      PERMIFY_INSECURE: 'TRUE',
      PLATFORM_SUPER_ADMIN_EMAILS: ' Admin@Pintell.uz , ,ops@pintell.uz ',
    });
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.DATABASE_POOL_MAX).toBe(25);
    expect(env.PERMIFY_INSECURE).toBe(true);
    expect(env.PLATFORM_SUPER_ADMIN_EMAILS).toEqual(['admin@pintell.uz', 'ops@pintell.uz']);
  });

  it('reports every problem at once, naming variables but never values', () => {
    const failure = issuesOf(() =>
      parseEnv(apiEnv, {
        ...VALID,
        DATABASE_URL: 'mysql://root:hunter2@db/pintell',
        CLERK_SECRET_KEY: 'hunter2-not-a-key',
        CLERK_AUTHORIZED_PARTIES: 'https://pintell.uz/app',
        DATABASE_POOL_MAX: 'ten',
        REDIS_URL: undefined,
      }),
    );
    const variables = failure.issues.map((issue) => issue.variable).sort();
    expect(variables).toEqual(
      [
        'CLERK_AUTHORIZED_PARTIES.0',
        'CLERK_SECRET_KEY',
        'DATABASE_POOL_MAX',
        'DATABASE_URL',
        'REDIS_URL',
      ].sort(),
    );
    expect(failure.issues.find((issue) => issue.variable === 'REDIS_URL')?.message).toBe(
      'is required',
    );
    expect(failure.message).toContain('(5 problems)');
    expect(failure.message).not.toContain('hunter2');
    expect(failure.message).not.toContain('mysql://');
  });

  it('rejects invalid booleans and out-of-range numbers', () => {
    const failure = issuesOf(() =>
      parseEnv(z.object({ ...permifyEnv.shape, ...sentryEnv.shape }), {
        PERMIFY_ENDPOINT: 'permify:3478',
        PERMIFY_INSECURE: 'maybe',
        SENTRY_TRACES_SAMPLE_RATE: '1.5',
      }),
    );
    expect(failure.issues.map((issue) => issue.variable).sort()).toEqual([
      'PERMIFY_INSECURE',
      'SENTRY_TRACES_SAMPLE_RATE',
    ]);
  });

  it('allows optional integrations to be blank', () => {
    const env = parseEnv(z.object({ ...sentryEnv.shape, ...telegramEnv.shape }), {
      SENTRY_DSN: '',
      TELEGRAM_BOT_TOKEN: '',
      TELEGRAM_CHANNEL_ID: ' ',
    });
    expect(env.SENTRY_DSN).toBeUndefined();
    expect(env.TELEGRAM_BOT_TOKEN).toBeUndefined();
    expect(env.TELEGRAM_API_URL).toBe('https://api.telegram.org');
    expect(env.SENTRY_TRACES_SAMPLE_RATE).toBe(0);
  });

  it('parses storage settings from the example file', () => {
    const source = {
      S3_ENDPOINT: 'http://localhost:9000',
      S3_BUCKET: 'pintell-documents',
      S3_ACCESS_KEY_ID: 'pintell',
      S3_SECRET_ACCESS_KEY: 'pintell-dev-secret',
      S3_FORCE_PATH_STYLE: 'true',
    };
    const env = parseEnv(storageEnv, source);
    expect(env).toMatchObject({ S3_REGION: 'auto', S3_FORCE_PATH_STYLE: true });
    expect(() => parseEnv(storageEnv, { ...source, S3_BUCKET: 'Bad_Bucket' })).toThrow(
      EnvValidationError,
    );
  });

  it('accepts only webhook secrets svix can decode at boot', () => {
    const secret = (value: string) =>
      parseEnv(clerkEnv.pick({ CLERK_WEBHOOK_SIGNING_SECRET: true }), {
        CLERK_WEBHOOK_SIGNING_SECRET: value,
      });
    for (const valid of [
      'whsec_ZGV2LXBsYWNlaG9sZGVy',
      'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
      'whsec_c2VjcmV0LW90aGVyLXNlY3JldC0xMjM0NQ==',
      'whsec_YQ==',
    ]) {
      expect(() => secret(valid)).not.toThrow();
    }
    // Short of four characters, outside the alphabet, padded in the middle or past two `=`.
    for (const invalid of ['whsec_dev', 'whsec_dev-secret', 'whsec_ab=c', 'whsec_a===']) {
      const error = issuesOf(() => secret(invalid));
      expect(new Set(error.issues.map((issue) => issue.variable))).toEqual(
        new Set(['CLERK_WEBHOOK_SIGNING_SECRET']),
      );
      expect(error.message).not.toContain(invalid);
    }
  });

  it('validates Telegram credentials by shape', () => {
    const schema = telegramEnv;
    expect(() =>
      parseEnv(schema, {
        TELEGRAM_BOT_TOKEN: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef012',
        TELEGRAM_CHANNEL_ID: '@pintell_ops',
      }),
    ).not.toThrow();
    expect(() => parseEnv(schema, { TELEGRAM_BOT_TOKEN: 'not-a-token' })).toThrow(
      EnvValidationError,
    );
    expect(() => parseEnv(schema, { TELEGRAM_CHANNEL_ID: 'ops channel' })).toThrow(
      EnvValidationError,
    );
  });

  it('builds lists of any string-typed item', () => {
    const queues = z.object({ WORKER_QUEUES: envList(z.enum(['ingest', 'extract']), { min: 1 }) });
    expect(parseEnv(queues, { WORKER_QUEUES: 'ingest,extract' }).WORKER_QUEUES).toEqual([
      'ingest',
      'extract',
    ]);
    expect(() => parseEnv(queues, { WORKER_QUEUES: ',' })).toThrow(EnvValidationError);
  });
});

describe('normaliseEnv', () => {
  it('keeps set values and drops blanks', () => {
    expect(normaliseEnv({ A: ' x ', B: '', C: undefined })).toEqual({
      A: 'x',
      B: undefined,
      C: undefined,
    });
  });
});
