import { type ApiConfig, loadApiConfig } from '../config/api-config.js';

/** Svix's documented example secret: valid base64, never used outside tests. */
export const TEST_WEBHOOK_SECRET = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';

/** A complete, valid environment pointing at nothing reachable. */
export const TEST_ENV: Readonly<Record<string, string>> = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  RELEASE: 'test-release',
  DATABASE_URL: 'postgres://pintell:pintell@127.0.0.1:1/pintell',
  REDIS_URL: 'redis://127.0.0.1:1',
  CLERK_SECRET_KEY: 'sk_test_pintell',
  CLERK_PUBLISHABLE_KEY: 'pk_test_pintell',
  CLERK_WEBHOOK_SIGNING_SECRET: TEST_WEBHOOK_SECRET,
  CLERK_AUTHORIZED_PARTIES: 'http://localhost:3000,http://localhost:3001',
  PERMIFY_ENDPOINT: '127.0.0.1:1',
  PERMIFY_INSECURE: 'true',
  S3_ENDPOINT: 'http://127.0.0.1:1',
  S3_BUCKET: 'pintell-test',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'test-secret',
  S3_FORCE_PATH_STYLE: 'true',
  CORS_ALLOWED_ORIGINS: 'http://localhost:3000',
  SHUTDOWN_DRAIN_MS: '0',
  PLATFORM_SUPER_ADMIN_EMAILS: 'Ops@Pintell.uz',
};

export function testConfig(overrides: Readonly<Record<string, string>> = {}): ApiConfig {
  return loadApiConfig({ ...TEST_ENV, ...overrides });
}
