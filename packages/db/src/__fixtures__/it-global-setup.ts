import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { migrate } from 'drizzle-orm/postgres-js/migrator';
import type { TestProject } from 'vitest/node';

import { createDatabase } from '../client.js';
import { seedReferenceData } from '../seed/run.js';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The throwaway database of this integration run; absent in the regular run. */
    itDatabaseUrl: string | undefined;
  }
}

const MIGRATIONS_FOLDER = join(import.meta.dirname, '..', '..', 'migrations');

/**
 * Global setup of `vitest.int.config.ts`: a new database `pintell_it_<random>`
 * on the TEST_DATABASE_URL server, migrated from this package's migrations and
 * seeded like a deploy, then dropped when the run ends. The database the URL
 * names is only used to connect; its rows are never read or written. The role
 * needs CREATEDB and, for migration 0000's `vector`, superuser rights (the dev
 * compose user and CI's `postgres` have both).
 */
export async function setup(project: TestProject): Promise<() => Promise<void>> {
  const serverUrl = process.env.TEST_DATABASE_URL?.trim() ?? '';
  const name = `pintell_it_${randomBytes(6).toString('hex')}`;
  const server = createDatabase({
    url: serverUrl,
    maxConnections: 1,
    applicationName: 'pintell-it',
  });
  const drop = async (): Promise<void> => {
    try {
      await server.sql`drop database if exists ${server.sql(name)} with (force)`;
    } finally {
      await server.close();
    }
  };
  await server.sql`create database ${server.sql(name)}`;
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const target = createDatabase({
    url: url.toString(),
    maxConnections: 1,
    applicationName: 'pintell-it-migrate',
  });
  try {
    await migrate(target.db, { migrationsFolder: MIGRATIONS_FOLDER });
    await seedReferenceData(target.db);
  } catch (error) {
    await target.close();
    await drop();
    throw error;
  }
  await target.close();
  project.provide('itDatabaseUrl', url.toString());
  return drop;
}
