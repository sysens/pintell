import { createDatabase, type DatabaseHandle, type Executor } from '@pintell/db';
import { Redis } from 'ioredis';

import { silentLog } from '../../../common/logging/log-sink.js';
import { type AuditEntry, AuditService } from '../../../infrastructure/audit/audit.service.js';
import { type CacheSpec, CacheService } from '../../../infrastructure/cache/cache.service.js';

/**
 * A real handle that never connects: postgres.js opens connections on the
 * first query, and every fake built on it overrides the methods it is asked
 * for. A test that reaches the database fails with a connection error.
 */
export const STUB_DATABASE: DatabaseHandle = createDatabase({
  url: 'postgres://stub:stub@127.0.0.1:1/stub',
  maxConnections: 1,
  connectTimeoutSeconds: 1,
});

/** Runs the transaction callback on the stub; fakes ignore the executor. */
export function stubTransaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
  return work(STUB_DATABASE.db);
}

/** Never connects (lazy) and is never asked: `getOrLoad` always loads. */
export class PassthroughCache extends CacheService {
  readonly namespaces: string[] = [];

  constructor() {
    super(new Redis('redis://127.0.0.1:1', { lazyConnect: true }), silentLog);
  }

  override getOrLoad<Value>(spec: CacheSpec<Value>, load: () => Promise<Value>): Promise<Value> {
    this.namespaces.push(spec.namespace);
    return load();
  }
}

export class RecordingAudit extends AuditService {
  readonly entries: AuditEntry[] = [];

  constructor() {
    super(STUB_DATABASE);
  }

  override record(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }
}
