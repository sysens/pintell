import { join } from 'node:path';

import { ensureError } from '@pintell/contracts';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

import { createDatabase } from '../client.js';
import { readDatabaseUrl } from './env.js';

// Applies every pending migration in ./migrations. Run as a one-off job before
// a release takes traffic (docs/ARCHITECTURE.md, "Environments and delivery").

const MIGRATIONS_FOLDER = join(import.meta.dirname, '..', '..', 'migrations');

// Arbitrary constant that identifies this lock and nothing else. Two release
// jobs started together would otherwise both try to apply the same migration.
const MIGRATION_LOCK_ID = 7_243_551_001;

async function main(): Promise<void> {
  const handle = createDatabase({
    url: readDatabaseUrl(process.env),
    // One connection holds the advisory lock, one runs the migrations.
    maxConnections: 2,
    applicationName: 'pintell-migrate',
  });
  const lock = await handle.sql.reserve();
  try {
    await lock`select pg_advisory_lock(${MIGRATION_LOCK_ID})`;
    try {
      await migrate(handle.db, { migrationsFolder: MIGRATIONS_FOLDER });
    } finally {
      await lock`select pg_advisory_unlock(${MIGRATION_LOCK_ID})`;
    }
    process.stdout.write('Migrations applied.\n');
  } finally {
    lock.release();
    await handle.close();
  }
}

try {
  await main();
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`Migration failed: ${failure.stack ?? failure.message}\n`);
  process.exitCode = 1;
}
