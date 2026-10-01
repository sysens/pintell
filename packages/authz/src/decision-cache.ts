import type { Authz } from './client.js';
import type { CheckInput } from './mapping.js';
import type { EntityType } from './model.js';

export interface DecisionCacheOptions {
  /**
   * How long a decision is reused. Keep it short (seconds): a revoked
   * membership stays effective for at most this long. Writes that must be
   * visible at once pass their snap token, which is part of the key.
   */
  readonly ttlMs: number;
  /** Upper bound on remembered decisions; the least recently used go first. */
  readonly maxEntries?: number;
  /** Clock override for tests. */
  readonly now?: () => number;
}

export interface CachedAuthz {
  check<Entity extends EntityType>(input: CheckInput<Entity>): Promise<boolean>;
  /** Forget every decision (e.g. after a bulk relationship change). */
  clear(): void;
  readonly size: number;
}

interface Entry {
  readonly allowed: boolean;
  readonly expiresAt: number;
}

const DEFAULT_MAX_ENTRIES = 10_000;

/** entity + permission + subject + snap token; `|` and `#` cannot appear in Permify names. */
export function decisionKey<Entity extends EntityType>(input: CheckInput<Entity>): string {
  const { entity, permission, subject, snapToken } = input;
  const subjectRelation = subject.relation === undefined ? '' : `#${subject.relation}`;
  return [
    `${entity.type}:${entity.id}`,
    permission,
    `${subject.type}:${subject.id}${subjectRelation}`,
    snapToken ?? '',
  ].join('|');
}

/**
 * In-process memo of `check` answers, for request paths that ask the same
 * question several times (a list page checking each row's organization).
 * Only answers are cached; failures always reach the caller.
 */
export function withDecisionCache(
  authz: Pick<Authz, 'check'>,
  options: DecisionCacheOptions,
): CachedAuthz {
  const { ttlMs } = options;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const now = options.now ?? Date.now;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('Decision cache TTL must be a positive number of milliseconds.');
  }
  if (!Number.isInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError('Decision cache size must be a positive integer.');
  }
  const entries = new Map<string, Entry>();

  function remember(key: string, allowed: boolean): void {
    entries.delete(key);
    entries.set(key, { allowed, expiresAt: now() + ttlMs });
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next();
      if (oldest.done === true) {
        break;
      }
      entries.delete(oldest.value);
    }
  }

  return {
    async check(input) {
      const key = decisionKey(input);
      const cached = entries.get(key);
      if (cached !== undefined) {
        if (cached.expiresAt > now()) {
          // A Map iterates in insertion order, so re-inserting makes this the
          // most recently used entry and eviction takes the least recent.
          entries.delete(key);
          entries.set(key, cached);
          return cached.allowed;
        }
        entries.delete(key);
      }
      const allowed = await authz.check(input);
      remember(key, allowed);
      return allowed;
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
}
