import { describe, expect, it } from 'vitest';

import { checkMirrorEnv, mirrorConnection, mirrorEnv } from './mirror.js';
import { EnvValidationError, parseEnv } from './parse-env.js';

const schema = mirrorEnv.superRefine(checkMirrorEnv);

// Shapes only: the curve points are checked by the SDK at boot, not here.
const KEYS = JSON.stringify({
  signingKey: { kty: 'OKP', crv: 'Ed25519', x: 'c2lnbmluZy1wdWJsaWM', d: 'c2lnbmluZy1zZWNyZXQ' },
  encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'ZW5jLXB1YmxpYw', d: 'ZW5jLXNlY3JldA' },
});

const CONNECTED = {
  MIRROR_MODE: 'shadow',
  IFI_BASE_URL: 'https://ifi.example.com',
  IFI_CLIENT_ID: 'pintell',
  IFI_CLIENT_KEYS: KEYS,
};

function failure(source: Record<string, string>): EnvValidationError {
  try {
    parseEnv(schema, source);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return error;
    }
    throw error;
  }
  throw new Error('expected the environment to be refused');
}

describe('mirrorEnv', () => {
  it('is off, and needs nothing, by default', () => {
    const env = parseEnv(schema, {});
    expect(env.MIRROR_MODE).toBe('off');
    expect(mirrorConnection(env)).toEqual({ mode: 'off', connection: null });
  });

  it('builds the connection for shadow and write', () => {
    const env = parseEnv(schema, { ...CONNECTED, MIRROR_MODE: 'write' });
    expect(mirrorConnection(env)).toEqual({
      mode: 'write',
      connection: {
        baseUrl: 'https://ifi.example.com',
        clientId: 'pintell',
        clientKeys: KEYS,
        serviceKeys: null,
      },
    });
  });

  it('names every connection variable a mode other than off is missing', () => {
    const error = failure({ MIRROR_MODE: 'write' });
    expect(error.issues.map((issue) => issue.variable).sort()).toEqual([
      'IFI_BASE_URL',
      'IFI_CLIENT_ID',
      'IFI_CLIENT_KEYS',
    ]);
  });

  it('refuses keys of the wrong shape without echoing the secret', () => {
    const wrongCurve = JSON.stringify({
      signingKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
      encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
    });
    for (const keys of ['not json', '{"signingKey":{}}', wrongCurve]) {
      const error = failure({ ...CONNECTED, IFI_CLIENT_KEYS: keys });
      expect(error.issues.map((issue) => issue.variable)).toEqual(['IFI_CLIENT_KEYS']);
      expect(error.message).not.toContain('ZA');
    }
  });

  it('accepts only an https origin, or http for a local aggregator', () => {
    for (const url of ['http://ifi.example.com', 'https://ifi.example.com/v1', 'https://x.io/']) {
      expect(failure({ ...CONNECTED, IFI_BASE_URL: url }).issues[0]?.variable).toBe('IFI_BASE_URL');
    }
    expect(parseEnv(schema, { ...CONNECTED, IFI_BASE_URL: 'http://localhost:8080' })).toMatchObject(
      { IFI_BASE_URL: 'http://localhost:8080' },
    );
  });

  it('takes pinned service keys as a JSON array of public Ed25519 JWKs', () => {
    const pinned = JSON.stringify([
      { kty: 'OKP', crv: 'Ed25519', x: 'c2VydmljZQ', kid: 'k1', alg: 'EdDSA', use: 'sig' },
    ]);
    const env = parseEnv(schema, { ...CONNECTED, IFI_SERVICE_KEYS: pinned });
    expect(mirrorConnection(env).connection?.serviceKeys).toBe(pinned);
    expect(failure({ ...CONNECTED, IFI_SERVICE_KEYS: '[]' }).issues[0]?.variable).toBe(
      'IFI_SERVICE_KEYS',
    );
  });
});
