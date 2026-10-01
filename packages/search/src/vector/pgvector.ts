import { EMBEDDING_DIMENSIONS, type Executor } from '@pintell/db';
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

/**
 * Candidates the HNSW graph walk keeps (`hnsw.ef_search`). An HNSW scan
 * returns at most this many rows, and pgvector's default is 40 — so a request
 * for more candidates than that comes back short without any error. It is
 * raised to the request size per transaction, within pgvector's ceiling.
 */
export const DEFAULT_EF_SEARCH = 100;
export const MAX_EF_SEARCH = 1_000;

/** The first pgvector release with iterative index scans (`hnsw.iterative_scan`). */
const ITERATIVE_SCAN_SINCE: readonly [number, number, number] = [0, 8, 0];

export function efSearchFor(candidates: number, floor = DEFAULT_EF_SEARCH): number {
  return Math.min(MAX_EF_SEARCH, Math.max(floor, Math.ceil(candidates)));
}

/**
 * The pgvector text form of a query vector, checked before it reaches SQL: a
 * vector of the wrong width fails inside PostgreSQL with a message about
 * dimensions, and a NaN is accepted by nothing downstream.
 */
export function vectorLiteral(vector: readonly number[]): string {
  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new RangeError(
      `Expected a ${String(EMBEDDING_DIMENSIONS)}-dimension vector, got ${String(vector.length)}`,
    );
  }
  if (!vector.every((value) => Number.isFinite(value))) {
    throw new RangeError('A query vector must contain finite numbers only');
  }
  return JSON.stringify(vector);
}

/**
 * Cosine distance (`<=>`), the operator the `vector_cosine_ops` HNSW indexes
 * serve. Distance, not similarity: `1 - distance` is the cosine similarity the
 * thresholds in this package are written in.
 */
export function cosineDistance(column: AnyColumn | SQL, vector: readonly number[]): SQL<number> {
  return sql<number>`${column} <=> ${vectorLiteral(vector)}::vector`.mapWith(Number);
}

export function parseExtensionVersion(version: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(version.trim());
  if (match === null) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? '0')];
}

export function supportsIterativeScan(version: string | null): boolean {
  const parsed = version === null ? null : parseExtensionVersion(version);
  if (parsed === null) {
    return false;
  }
  for (let part = 0; part < 3; part += 1) {
    const have = parsed[part] ?? 0;
    const need = ITERATIVE_SCAN_SINCE[part] ?? 0;
    if (have !== need) {
      return have > need;
    }
  }
  return true;
}

export interface VectorCapabilities {
  /** `pg_extension.extversion`, or null when the extension is not installed. */
  version: string | null;
  iterativeScan: boolean;
}

export async function readVectorCapabilities(db: Executor): Promise<VectorCapabilities> {
  const rows = await db.execute<{ extversion: string }>(
    sql`select extversion from pg_extension where extname = 'vector'`,
  );
  const version = rows[0]?.extversion ?? null;
  return { version, iterativeScan: supportsIterativeScan(version) };
}

/**
 * Reads the extension version once per process. The guard exists because on
 * pgvector < 0.8 the `hnsw` prefix is reserved and setting an unknown
 * `hnsw.iterative_scan` aborts the transaction. A failed probe is not
 * remembered: it rejects for its caller and the next search asks again.
 */
export class VectorCapabilityProbe {
  private cached: Promise<VectorCapabilities> | null = null;

  constructor(private readonly db: Executor) {}

  read(): Promise<VectorCapabilities> {
    if (this.cached !== null) {
      return this.cached;
    }
    const pending = readVectorCapabilities(this.db);
    this.cached = pending;
    pending.catch(() => {
      if (this.cached === pending) {
        this.cached = null;
      }
    });
    return pending;
  }
}

export interface VectorSessionSettings {
  efSearch: number;
  /**
   * Keep walking the graph until enough rows pass the WHERE clause. Without
   * it a filtered ANN query is a post-filter over the first `ef_search`
   * neighbours: a search scoped to one tender returns however many of the
   * global top 100 happened to belong to it — usually none.
   */
  iterativeScan: boolean;
}

/**
 * One statement, transaction-local (`set_config(..., true)`), so a pooled
 * connection never carries these settings into another request. `relaxed_order`
 * may return neighbours slightly out of order; every query that uses it sorts
 * again outside the index scan.
 */
export function vectorSessionStatement(settings: VectorSessionSettings): SQL {
  const efSearch = String(efSearchFor(settings.efSearch, 1));
  if (!settings.iterativeScan) {
    return sql`select set_config('hnsw.ef_search', ${efSearch}, true)`;
  }
  return sql`select set_config('hnsw.ef_search', ${efSearch}, true), set_config('hnsw.iterative_scan', 'relaxed_order', true)`;
}

/**
 * Runs `work` in a transaction that carries the vector search settings. The
 * transaction is only the settings' scope: BEGIN, one `set_config`, the
 * queries, COMMIT.
 */
export async function withVectorSession<T>(
  db: Executor,
  settings: VectorSessionSettings,
  work: (tx: Executor) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(vectorSessionStatement(settings));
    return work(tx);
  });
}
