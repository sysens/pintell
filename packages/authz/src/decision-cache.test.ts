import { describe, expect, it, vi } from 'vitest';

import { decisionKey, withDecisionCache } from './decision-cache.js';
import type { CheckInput } from './mapping.js';
import type { EntityType } from './model.js';

const question: CheckInput<'organization'> = {
  entity: { type: 'organization', id: 'o1' },
  permission: 'use_product',
  subject: { type: 'user', id: 'u1' },
};

function setup(ttlMs = 1000, maxEntries?: number) {
  let clock = 0;
  const check = vi.fn<(input: CheckInput<EntityType>) => Promise<boolean>>(() =>
    Promise.resolve(true),
  );
  const cache = withDecisionCache(
    { check },
    { ttlMs, now: () => clock, ...(maxEntries === undefined ? {} : { maxEntries }) },
  );
  return {
    cache,
    check,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe('decisionKey', () => {
  it('distinguishes entity, permission, subject, subject relation and snap token', () => {
    const keys = new Set([
      decisionKey(question),
      decisionKey({ ...question, permission: 'view' }),
      decisionKey({ ...question, entity: { type: 'organization', id: 'o2' } }),
      decisionKey({ ...question, subject: { type: 'user', id: 'u2' } }),
      decisionKey({ ...question, subject: { type: 'console_role', id: 'u1', relation: 'member' } }),
      decisionKey({ ...question, snapToken: 'snap-1' }),
    ]);
    expect(keys.size).toBe(6);
  });
});

describe('withDecisionCache', () => {
  it('answers repeated questions from memory until the TTL passes', async () => {
    const { cache, check, advance } = setup(1000);
    await expect(cache.check(question)).resolves.toBe(true);
    advance(999);
    await cache.check(question);
    expect(check).toHaveBeenCalledTimes(1);
    advance(1);
    await cache.check(question);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('caches denials too, and keys on the snap token for read-your-writes', async () => {
    const { cache, check } = setup();
    check.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(cache.check(question)).resolves.toBe(false);
    await expect(cache.check(question)).resolves.toBe(false);
    await expect(cache.check({ ...question, snapToken: 'after-confirm' })).resolves.toBe(true);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('never caches a failure', async () => {
    const { cache, check } = setup();
    check.mockRejectedValueOnce(new Error('permify down'));
    await expect(cache.check(question)).rejects.toThrow('permify down');
    await expect(cache.check(question)).resolves.toBe(true);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('evicts the least recently used decision beyond maxEntries', async () => {
    const { cache, check } = setup(10_000, 2);
    const other = { ...question, entity: { type: 'organization', id: 'o2' } } as const;
    const third = { ...question, entity: { type: 'organization', id: 'o3' } } as const;
    await cache.check(question);
    await cache.check(other);
    await cache.check(question);
    await cache.check(third);
    expect(cache.size).toBe(2);
    await cache.check(question);
    expect(check).toHaveBeenCalledTimes(3);
    await cache.check(other);
    expect(check).toHaveBeenCalledTimes(4);
  });

  it('forgets everything on clear and validates its options', async () => {
    const { cache, check } = setup();
    await cache.check(question);
    cache.clear();
    expect(cache.size).toBe(0);
    await cache.check(question);
    expect(check).toHaveBeenCalledTimes(2);
    expect(() => withDecisionCache({ check }, { ttlMs: 0 })).toThrow(RangeError);
    expect(() => withDecisionCache({ check }, { ttlMs: 10, maxEntries: 0 })).toThrow(RangeError);
  });
});
