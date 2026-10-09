import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { IT_DATABASE_URL, openItDatabase } from '../__fixtures__/it-database.js';
import type { DatabaseHandle } from '../client.js';
import { isLockTimeout, MIGRATION_LOCK_ID, runMigrations } from './run-migrations.js';

// Each case is a one-migration folder of its own, recorded in its own bookkeeping
// table, so the run's real migrations and their record are never touched.
const TABLE = 'it_migrate_lock_probe';
const LOCK_TIMEOUT_MS = 200;

const folders: string[] = [];

function migrationFolder(column: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'pintell-migrate-'));
  folders.push(folder);
  mkdirSync(join(folder, 'meta'));
  const entry = { idx: 0, version: '7', when: 1, tag: '0000_probe', breakpoints: true };
  const journal = { version: '7', dialect: 'postgresql', entries: [entry] };
  writeFileSync(join(folder, 'meta', '_journal.json'), JSON.stringify(journal));
  writeFileSync(
    join(folder, '0000_probe.sql'),
    `ALTER TABLE "${TABLE}" ADD COLUMN "${column}" integer;`,
  );
  return folder;
}

describe.skipIf(IT_DATABASE_URL === undefined)('runMigrations against PostgreSQL', () => {
  let handle: DatabaseHandle;
  const url = IT_DATABASE_URL ?? '';

  async function columns(): Promise<string[]> {
    const rows = await handle.sql<{ name: string }[]>`
      select column_name as name from information_schema.columns
      where table_name = ${TABLE} order by column_name`;
    return rows.map((row) => row.name);
  }

  /** A second session holding `statement`'s lock until `release` is called. */
  async function holdLock(statement: string): Promise<{ release: () => Promise<void> }> {
    const holder = await handle.sql.reserve();
    await holder`begin`;
    await holder.unsafe(statement);
    let released: Promise<void> | undefined;
    return {
      release: () => {
        released ??= holder`rollback`.then(() => {
          holder.release();
        });
        return released;
      },
    };
  }

  beforeAll(async () => {
    handle = openItDatabase(4);
    await handle.sql`create table ${handle.sql(TABLE)} (id integer)`;
  });

  afterAll(async () => {
    await handle.sql`drop table if exists ${handle.sql(TABLE)}`;
    await handle.close();
    for (const folder of folders) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('gives up a lock wait at lock_timeout and applies the migration on a later run', async () => {
    const lock = await holdLock(`lock table "${TABLE}" in access exclusive mode`);
    const retries: number[] = [];
    await runMigrations({
      url,
      migrationsFolder: migrationFolder('after_retry'),
      migrationsTable: '__it_probe_after_retry',
      lockTimeoutMs: LOCK_TIMEOUT_MS,
      retryDelayMs: 100,
      onRetry: (attempt) => {
        retries.push(attempt);
        void lock.release();
      },
    });
    await lock.release();
    expect(retries).toEqual([1]);
    expect(await columns()).toContain('after_retry');
  });

  it('fails with the lock timeout after the last run, having applied nothing', async () => {
    const lock = await holdLock(`lock table "${TABLE}" in access exclusive mode`);
    const retries: number[] = [];
    const failure = await runMigrations({
      url,
      migrationsFolder: migrationFolder('never'),
      migrationsTable: '__it_probe_never',
      lockTimeoutMs: LOCK_TIMEOUT_MS,
      attempts: 2,
      retryDelayMs: 50,
      onRetry: (attempt) => retries.push(attempt),
    }).then(
      () => null,
      (error: Error) => error,
    );
    await lock.release();
    expect(failure).toBeInstanceOf(Error);
    expect(failure !== null && isLockTimeout(failure)).toBe(true);
    expect(retries).toEqual([1]);
    expect(await columns()).not.toContain('never');
    const recorded = await handle.sql`select 1 from drizzle.__it_probe_never`;
    expect(recorded).toHaveLength(0);
  });

  it('waits for another migrator however long it takes, lock_timeout notwithstanding', async () => {
    const lock = await holdLock(`select pg_advisory_xact_lock(${MIGRATION_LOCK_ID})`);
    const releasing = sleep(LOCK_TIMEOUT_MS * 3).then(() => lock.release());
    await runMigrations({
      url,
      migrationsFolder: migrationFolder('after_wait'),
      migrationsTable: '__it_probe_after_wait',
      lockTimeoutMs: LOCK_TIMEOUT_MS,
      attempts: 1,
    });
    await releasing;
    expect(await columns()).toContain('after_wait');
  });
});
