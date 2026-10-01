import { Injectable } from '@nestjs/common';
import type { Authz } from '@pintell/authz';
import { ensureError } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import type { Redis } from '@pintell/server-kit';
import { sql } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../common/logging/log-sink.js';
import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { InjectAuthz } from '../../infrastructure/authz/authz.tokens.js';
import { InjectDatabase } from '../../infrastructure/database/database.module.js';
import { InjectCacheRedis } from '../../infrastructure/redis/redis.tokens.js';
import {
  aggregateReadiness,
  DependencyNotReady,
  type Readiness,
  runProbe,
  type WorkerHeartbeat,
  workerHeartbeatSchema,
} from './readiness.js';

const PROBE_TIMEOUT_MS = 2000;
/**
 * The endpoint is public and every call touches three services; within this window
 * callers share one result, so a flood of probes cannot become a flood of queries.
 */
const RESULT_TTL_MS = 2000;
const HEARTBEAT_PATTERN = 'pintell:worker:heartbeat:*';
const MAX_SCAN_ROUNDS = 20;

/** A heartbeat another release wrote in a shape we do not know is skipped, not fatal. */
function parseHeartbeat(value: string): WorkerHeartbeat | null {
  try {
    const parsed = workerHeartbeatSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

@Injectable()
export class ReadinessService {
  private cached: { readonly value: Promise<Readiness>; readonly expiresAt: number } | null = null;

  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectAuthz() private readonly authz: Authz,
    @InjectConfig() private readonly config: ApiConfig,
    @InjectPinoLogger(ReadinessService.name) private readonly logger: LogSink,
  ) {}

  check(): Promise<Readiness> {
    const now = Date.now();
    if (this.cached === null || this.cached.expiresAt <= now) {
      this.cached = { value: this.evaluate(), expiresAt: now + RESULT_TTL_MS };
    }
    return this.cached.value;
  }

  private async evaluate(): Promise<Readiness> {
    const [database, redis, permify, workers] = await Promise.all([
      runProbe(async () => {
        await this.database.db.execute(sql`select 1`);
      }, PROBE_TIMEOUT_MS),
      runProbe(async () => {
        await this.redis.ping();
      }, PROBE_TIMEOUT_MS),
      runProbe(async () => {
        if ((await this.authz.readSchemaVersion()) === null) {
          throw new DependencyNotReady('no authorization schema written');
        }
      }, PROBE_TIMEOUT_MS),
      this.workers(),
    ]);
    const readiness = aggregateReadiness(
      { database, redis, permify },
      workers,
      this.config.release,
    );
    if (readiness.status === 'down') {
      this.logger.warn({ checks: readiness.checks }, 'not ready');
    }
    return readiness;
  }

  /** Live workers from their heartbeat keys (SCAN, never KEYS: it blocks Redis). */
  private async workers(): Promise<WorkerHeartbeat[]> {
    try {
      const keys: string[] = [];
      let cursor = '0';
      for (let round = 0; round < MAX_SCAN_ROUNDS; round += 1) {
        const [next, batch] = await this.redis.scan(
          cursor,
          'MATCH',
          HEARTBEAT_PATTERN,
          'COUNT',
          100,
        );
        keys.push(...batch);
        cursor = next;
        if (cursor === '0') {
          break;
        }
      }
      if (keys.length === 0) {
        return [];
      }
      const values = await this.redis.mget(...keys);
      return values.flatMap((value) => {
        const heartbeat = value === null ? null : parseHeartbeat(value);
        return heartbeat === null ? [] : [heartbeat];
      });
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'could not read worker heartbeats');
      return [];
    }
  }
}
