import { Inject, Injectable } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { organizations, users } from '@pintell/db/schema';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import type { LogSink } from '../logging/log-sink.js';
import type { Principal } from './principal.js';

/** "Last seen" is written at most this often per person and per organization. */
export const ACTIVITY_WRITE_INTERVAL_MS = 5 * 60_000;
/** Bounds the per-replica memory of recent writes; the oldest entries go first. */
export const MAX_TRACKED_SESSIONS = 50_000;

/** Where last-seen instants are kept. */
export abstract class ActivityStore {
  /**
   * Sets the instants to `at` unless one is already newer than `staleBefore`,
   * so replicas that each remember their own writes still write rarely.
   */
  abstract touch(
    userId: string,
    organizationId: string | null,
    at: Date,
    staleBefore: Date,
  ): Promise<void>;
}

@Injectable()
export class DrizzleActivityStore extends ActivityStore {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {
    super();
  }

  async touch(
    userId: string,
    organizationId: string | null,
    at: Date,
    staleBefore: Date,
  ): Promise<void> {
    // `updated_at` is kept as it was: being seen is not an edit of the row.
    await this.database.db
      .update(users)
      .set({ lastSeenAt: at, updatedAt: sql`${users.updatedAt}` })
      .where(
        and(eq(users.id, userId), or(isNull(users.lastSeenAt), lt(users.lastSeenAt, staleBefore))),
      );
    if (organizationId !== null) {
      await this.database.db
        .update(organizations)
        .set({ lastActiveAt: at, updatedAt: sql`${organizations.updatedAt}` })
        .where(
          and(
            eq(organizations.id, organizationId),
            or(isNull(organizations.lastActiveAt), lt(organizations.lastActiveAt, staleBefore)),
          ),
        );
    }
  }
}

/**
 * Records when a person (and their active organization) last used the API —
 * the legacy console's "last seen". Kept off the request path: the write is
 * not awaited, happens once per interval per replica, and a failure is logged
 * rather than refusing a request that is otherwise fine.
 */
@Injectable()
export class ActivityTracker {
  private readonly written = new Map<string, number>();

  constructor(
    @Inject(ActivityStore) private readonly store: Pick<ActivityStore, 'touch'>,
    @InjectPinoLogger(ActivityTracker.name) private readonly logger: LogSink,
  ) {}

  record(principal: Principal, now: number = Date.now()): void {
    const key = `${principal.userId}\u0000${principal.organizationId ?? ''}`;
    const last = this.written.get(key);
    if (last !== undefined && now - last < ACTIVITY_WRITE_INTERVAL_MS) {
      return;
    }
    this.remember(key, now);
    void this.write(key, principal, now);
  }

  /** A failed write is forgotten, so the next request of the same person tries again. */
  private async write(key: string, principal: Principal, now: number): Promise<void> {
    try {
      await this.store.touch(
        principal.userId,
        principal.organizationId,
        new Date(now),
        new Date(now - ACTIVITY_WRITE_INTERVAL_MS),
      );
    } catch (error) {
      this.written.delete(key);
      this.logger.warn({ err: ensureError(error) }, 'last-seen time not recorded');
    }
  }

  /** Re-inserting moves a key to the end, so the map evicts in least-recent order. */
  private remember(key: string, at: number): void {
    this.written.delete(key);
    this.written.set(key, at);
    for (const oldest of this.written.keys()) {
      if (this.written.size <= MAX_TRACKED_SESSIONS) {
        break;
      }
      this.written.delete(oldest);
    }
  }
}
