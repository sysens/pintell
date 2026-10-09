import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { ensureError } from '@pintell/contracts';
import { type PostgresJsDatabase, drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

/** This package's migrations, applied in the order meta/_journal.json lists them. */
export const MIGRATIONS_FOLDER = join(import.meta.dirname, '..', '..', 'migrations');

// Arbitrary constant that identifies this lock and nothing else. Two release
// jobs started together would otherwise both try to apply the same migration.
export const MIGRATION_LOCK_ID = 7_243_551_001;

/** SQLSTATE `lock_not_available`, which `lock_timeout` raises. */
const LOCK_NOT_AVAILABLE = '55P03';

export const MIGRATION_DEFAULTS = {
  /** Longest wait for any one lock a migration takes. */
  lockTimeoutMs: 5000,
  /** Runs in all while a lock is not granted in time. */
  attempts: 5,
  /** The pause before retry n is n times this: 10 s, 20 s, 30 s, 40 s. */
  retryDelayMs: 10_000,
} as const;

export interface MigrationRunOptions {
  /** `postgres://…` of the database to migrate. */
  url: string;
  migrationsFolder?: string;
  /** Drizzle's record of applied migrations (`drizzle.__drizzle_migrations`); tests use their own. */
  migrationsTable?: string;
  lockTimeoutMs?: number;
  attempts?: number;
  retryDelayMs?: number;
  /** Told about each failed run that will be retried, before the pause. */
  onRetry?: (attempt: number, delayMs: number) => void;
}

function ignoreNotice(): void {
  // Deliberately empty: "schema drizzle already exists, skipping" and the like.
}

/**
 * True when `error`, or an error it wraps, is a lock timeout. Drizzle wraps the
 * driver's error in a `DrizzleQueryError` whose `cause` carries the SQLSTATE.
 */
export function isLockTimeout(error: Error): boolean {
  let current: Error | null = error;
  for (let depth = 0; depth < 4 && current !== null; depth += 1) {
    if ('code' in current && current.code === LOCK_NOT_AVAILABLE) {
      return true;
    }
    current = current.cause instanceof Error ? current.cause : null;
  }
  return false;
}

/**
 * Applies every pending migration, holding an advisory lock so that only one
 * process migrates at a time. Drizzle's migrator runs all pending migrations in
 * one transaction, so a failure leaves the schema exactly as it was (and a
 * migration cannot use `CREATE INDEX CONCURRENTLY`: docs/DEPLOYMENT.md).
 *
 * The release still serving keeps querying meanwhile. A DDL statement queued
 * for its lock behind a long query (a worker's sweep) would make every later
 * reader of that table queue behind it in turn: an outage of the live release.
 * So every connection starts with `lock_timeout`; a lock not granted in time
 * fails the transaction, which rolls back whole, and the run is tried again
 * after a growing pause, a bounded number of times.
 */
export async function runMigrations(options: MigrationRunOptions): Promise<void> {
  const client = postgres(options.url, {
    // One connection holds the advisory lock, one runs the migrations.
    max: 2,
    connect_timeout: 10,
    onnotice: ignoreNotice,
    // Startup parameters, so they hold on whichever connection the migrator's
    // transaction gets, and again after a reconnect.
    connection: {
      application_name: 'pintell-migrate',
      lock_timeout: options.lockTimeoutMs ?? MIGRATION_DEFAULTS.lockTimeoutMs,
    },
  });
  try {
    const lock = await client.reserve();
    try {
      // Waiting for another migrator is expected and holds no table lock, so
      // this is the one wait left unbounded.
      await lock`set lock_timeout = 0`;
      await lock`select pg_advisory_lock(${MIGRATION_LOCK_ID})`;
      try {
        await migrateWithRetries(drizzle({ client }), options);
      } finally {
        await lock`select pg_advisory_unlock(${MIGRATION_LOCK_ID})`;
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.end({ timeout: 5 });
  }
}

async function migrateWithRetries(
  db: PostgresJsDatabase,
  options: MigrationRunOptions,
): Promise<void> {
  const attempts = options.attempts ?? MIGRATION_DEFAULTS.attempts;
  const retryDelayMs = options.retryDelayMs ?? MIGRATION_DEFAULTS.retryDelayMs;
  const config = {
    migrationsFolder: options.migrationsFolder ?? MIGRATIONS_FOLDER,
    ...(options.migrationsTable === undefined ? {} : { migrationsTable: options.migrationsTable }),
  };
  for (let attempt = 1; ; attempt += 1) {
    try {
      await migrate(db, config);
      return;
    } catch (caught) {
      const error = ensureError(caught);
      if (attempt >= attempts || !isLockTimeout(error)) {
        throw error;
      }
      const delayMs = attempt * retryDelayMs;
      options.onRetry?.(attempt, delayMs);
      await sleep(delayMs);
    }
  }
}
