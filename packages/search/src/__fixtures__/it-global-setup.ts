import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { createDatabase } from '@pintell/db';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The throwaway database of this integration run; absent in the regular run. */
    itDatabaseUrl: string | undefined;
  }
}

/**
 * @pintell/db ships its SQL migrations beside `dist` (the API image runs them
 * from there), so the folder is found through the installed package rather
 * than a path into another workspace's sources.
 */
function migrationsFolder(): string {
  const entry = createRequire(import.meta.url).resolve('@pintell/db');
  return join(dirname(entry), '..', 'migrations');
}

/**
 * Global setup of `vitest.int.config.ts`: a new database `pintell_it_<random>`
 * on the TEST_DATABASE_URL server, migrated like a deploy and dropped when the
 * run ends (same contract as @pintell/db's integration run). The database the
 * URL names is only used to connect.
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
    await migrate(target.db, { migrationsFolder: migrationsFolder() });
  } catch (error) {
    await target.close();
    await drop();
    throw error;
  }
  await target.close();
  project.provide('itDatabaseUrl', url.toString());
  return drop;
}
