import { describe, expect, it } from 'vitest';

import { apiErrorSchema, ensureError } from './errors.js';

describe('ensureError', () => {
  it('returns Error instances unchanged', () => {
    const original = new TypeError('boom');
    expect(ensureError(original)).toBe(original);
  });

  it('wraps strings and other thrown values', () => {
    expect(ensureError('plain').message).toBe('plain');
    expect(ensureError(42).message).toBe('42');
    expect(ensureError(null).message).toBe('null');
  });
});

describe('apiErrorSchema', () => {
  it('accepts the envelope and rejects unknown codes', () => {
    const ok = apiErrorSchema.safeParse({
      error: { code: 'not_found', message: 'Not found.', status: 404 },
    });
    expect(ok.success).toBe(true);

    const bad = apiErrorSchema.safeParse({
      error: { code: 'made_up', message: 'x', status: 400 },
    });
    expect(bad.success).toBe(false);
  });
});
