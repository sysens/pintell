import { EnvValidationError } from '@pintell/server-kit';
import { describe, expect, it } from 'vitest';

import { testConfig } from '../testing/test-config.js';

describe('API configuration', () => {
  it('times statements out below the handler timeout by default', () => {
    expect(testConfig().database).toMatchObject({
      statementTimeoutMs: 25_000,
      idleInTransactionTimeoutMs: 60_000,
    });
    expect(
      testConfig({
        DATABASE_STATEMENT_TIMEOUT_MS: '0',
        DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MS: '120000',
      }).database,
    ).toMatchObject({ statementTimeoutMs: 0, idleInTransactionTimeoutMs: 120_000 });
    expect(() => testConfig({ DATABASE_STATEMENT_TIMEOUT_MS: '-1' })).toThrow(EnvValidationError);
  });

  it('refuses no trusted proxy hop while private networks skip rate limiting', () => {
    const refuse = () =>
      testConfig({ TRUSTED_PROXY_HOPS: '0', RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS: 'true' });
    expect(refuse).toThrow(EnvValidationError);
    expect(refuse).toThrow(/TRUSTED_PROXY_HOPS: must be at least 1/);
    expect(() => testConfig({ TRUSTED_PROXY_HOPS: '0' })).toThrow(EnvValidationError);
  });

  it('accepts the shipped combination and hop 0 without the exemption', () => {
    expect(
      testConfig({ TRUSTED_PROXY_HOPS: '1', RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS: 'true' }),
    ).toMatchObject({ http: { trustedProxyHops: 1 }, rateLimit: { exemptPrivateNetworks: true } });
    expect(
      testConfig({ TRUSTED_PROXY_HOPS: '0', RATE_LIMIT_EXEMPT_PRIVATE_NETWORKS: 'false' }),
    ).toMatchObject({ http: { trustedProxyHops: 0 }, rateLimit: { exemptPrivateNetworks: false } });
  });
});
