import { describe, expect, it } from 'vitest';

import { AuthzConfigError, authzConfigFromEnv } from './config.js';

describe('authzConfigFromEnv', () => {
  it('applies defaults for tenant, TLS and timeout', () => {
    expect(authzConfigFromEnv({ PERMIFY_ENDPOINT: 'localhost:3478' })).toEqual({
      endpoint: 'localhost:3478',
      tenantId: 't1',
      insecure: false,
      timeoutMs: 5000,
      token: undefined,
    });
  });

  it('reads booleans, the token and trims blank values to absent', () => {
    const config = authzConfigFromEnv({
      PERMIFY_ENDPOINT: ' permify:3478 ',
      PERMIFY_TENANT: 'production',
      PERMIFY_INSECURE: 'YES',
      PERMIFY_API_TOKEN: 'secret-key',
      PERMIFY_TIMEOUT_MS: '',
    });
    expect(config).toMatchObject({
      endpoint: 'permify:3478',
      tenantId: 'production',
      insecure: true,
      token: 'secret-key',
      timeoutMs: 5000,
    });
  });

  it('reports every problem at once without echoing values', () => {
    let failure: AuthzConfigError | undefined;
    try {
      authzConfigFromEnv({
        PERMIFY_TENANT: 'bad tenant!',
        PERMIFY_INSECURE: 'maybe',
        PERMIFY_TIMEOUT_MS: '-5',
        PERMIFY_API_TOKEN: 'top-secret-token',
      });
    } catch (error) {
      failure = error instanceof AuthzConfigError ? error : undefined;
    }
    expect(failure?.problems).toHaveLength(4);
    expect(failure?.message).toContain('PERMIFY_ENDPOINT is required');
    expect(failure?.message).not.toContain('top-secret-token');
    expect(failure?.message).not.toContain('bad tenant!');
  });

  it('rejects an endpoint that is not host:port', () => {
    expect(() => authzConfigFromEnv({ PERMIFY_ENDPOINT: 'http://permify' })).toThrow(
      AuthzConfigError,
    );
  });
});
