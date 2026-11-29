import type { ExtractTablesWithRelations } from 'drizzle-orm';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import {
  type PostgresJsDatabase,
  type PostgresJsQueryResultHKT,
  drizzle,
} from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import * as schema from './schema/index.js';

export type Schema = typeof schema;

/** The Drizzle handle every consumer queries through, typed with the full schema and relations. */
export type Database = PostgresJsDatabase<Schema>;

/** The handle passed to a `db.transaction(async (tx) => …)` callback. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * What `Database` and `Transaction` have in common. Helpers take an Executor,
 * so a caller decides whether they run on the pool or inside its transaction.
 */
export type Executor = PgDatabase<
  PostgresJsQueryResultHKT,
  Schema,
  ExtractTablesWithRelations<Schema>
>;

export interface DatabaseOptions {
  /** `postgres://user:password@host:port/database` */
  url: string;
  /** Pool size per process. Default 10 (DATABASE_POOL_MAX). */
  maxConnections?: number;
  /** Shown in `pg_stat_activity`, so a slow query can be traced to its process. */
  applicationName?: string;
  /** Close a connection idle for this long. Default 20 s. */
  idleTimeoutSeconds?: number;
  /** Give up connecting after this long. Default 10 s. */
  connectTimeoutSeconds?: number;
  /**
   * Receives server NOTICE messages (e.g. "extension already exists, skipping").
   * postgres.js prints them with console.log by default, which bypasses the
   * structured logger; without a handler they are dropped.
   */
  onNotice?: (notice: postgres.Notice) => void;
}

export interface DatabaseHandle {
  db: Database;
  /** The underlying postgres.js client, for LISTEN/NOTIFY or COPY. */
  sql: postgres.Sql;
  /** Drains the pool: waits up to `timeoutSeconds` for running queries, then closes. */
  close: (timeoutSeconds?: number) => Promise<void>;
}

const DEFAULT_MAX_CONNECTIONS = 10;
const DEFAULT_IDLE_TIMEOUT_SECONDS = 20;
const DEFAULT_CONNECT_TIMEOUT_SECONDS = 10;
const DEFAULT_CLOSE_TIMEOUT_SECONDS = 5;

function ignoreNotice(): void {
  // Deliberately empty: see DatabaseOptions.onNotice.
}

const RECONNECT_FIRST_PAUSE_SECONDS = 0.1;
const RECONNECT_LONGEST_PAUSE_SECONDS = 1;

/**
 * Seconds the pool waits before it tries to connect again, after `attempt`
 * failed attempts in a row: 0.1, 0.2, 0.4, 0.8, then one second, each shortened
 * by up to half so that processes do not retry in step.
 *
 * The driver's own schedule triples the wait up to 20 s. Version 4 keeps one
 * schedule for the whole pool and rejects every query at once while it waits,
 * so after a restart that took PostgreSQL three seconds a process went on
 * failing queries for 12 s at the median and 19 s at worst. With this schedule
 * it answers again within a second of the server
 * (scripts/postgres-restart-probe.mjs). One attempt a second is no load on a
 * server that is down.
 */
export function reconnectPauseSeconds(attempt: number, random: () => number = Math.random): number {
  const pause = RECONNECT_FIRST_PAUSE_SECONDS * 2 ** Math.max(attempt - 1, 0);
  return (0.5 + random() / 2) * Math.min(pause, RECONNECT_LONGEST_PAUSE_SECONDS);
}

/**
 * Opens a connection pool and the Drizzle handle over it.
 *
 * Prepared statements are on: each distinct query is parsed once per
 * connection. That requires a direct connection or a pooler that tracks prepared
 * statements (PgBouncer ≥ 1.21 with `max_prepared_statements`); a plain
 * transaction-mode pooler would fail with "prepared statement does not exist".
 *
 * The server decides every parameter's type (the driver's default since
 * version 4; `infer: true` would have it type booleans, dates and bigints from
 * JavaScript, as version 3 did). Nothing here needs that: Drizzle encodes a
 * column's value itself, and a raw `sql` template binds strings and numbers,
 * a timestamp as `toISOString()` (client.int.test.ts). Where a query does not
 * decide a value's type (the select list, an argument of an overloaded
 * function), give the value a cast.
 */
export function createDatabase(options: DatabaseOptions): DatabaseHandle {
  const client = postgres(options.url, {
    max: options.maxConnections ?? DEFAULT_MAX_CONNECTIONS,
    prepare: true,
    idle_timeout: options.idleTimeoutSeconds ?? DEFAULT_IDLE_TIMEOUT_SECONDS,
    connect_timeout: options.connectTimeoutSeconds ?? DEFAULT_CONNECT_TIMEOUT_SECONDS,
    backoff: (attempt) => reconnectPauseSeconds(attempt),
    onnotice: options.onNotice ?? ignoreNotice,
    connection: options.applicationName ? { application_name: options.applicationName } : {},
  });
  const db = drizzle({ client, schema, casing: 'snake_case' });
  return {
    db,
    sql: client,
    close: (timeoutSeconds = DEFAULT_CLOSE_TIMEOUT_SECONDS) =>
      client.end({ timeout: timeoutSeconds }),
  };
}
