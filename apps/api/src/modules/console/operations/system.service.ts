import { Inject, Injectable } from '@nestjs/common';
import type { Authz } from '@pintell/authz';
import { type ConfigEntry, type ConsoleSystem, ensureError } from '@pintell/contracts';
import { type DatabaseHandle, storedDocumentBytes } from '@pintell/db';
import { QUEUE_NAMES } from '@pintell/jobs';
import type { Redis } from '@pintell/server-kit';
import { sql } from 'drizzle-orm';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../../../common/logging/log-sink.js';
import type { ApiConfig } from '../../../config/api-config.js';
import { InjectConfig } from '../../../config/config.module.js';
import { InjectAuthz } from '../../../infrastructure/authz/authz.tokens.js';
import { InjectDatabase } from '../../../infrastructure/database/database.module.js';
import { QUEUES, type QueueRegistry } from '../../../infrastructure/queue/queue-registry.js';
import { InjectCacheRedis } from '../../../infrastructure/redis/redis.tokens.js';
import {
  DependencyNotReady,
  runProbe,
  type WorkerHeartbeat,
  workerHeartbeatSchema,
} from '../../health/readiness.js';
import { type ConsoleSettings, InjectConsoleSettings } from '../shared/console-settings.js';

const PROBE_TIMEOUT_MS = 2000;
const HEARTBEAT_PATTERN = 'pintell:worker:heartbeat:*';
const MAX_SCAN_ROUNDS = 20;

function parseHeartbeat(value: string | null): WorkerHeartbeat | null {
  if (value === null) {
    return null;
  }
  try {
    const parsed = workerHeartbeatSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    // A heartbeat in a shape this release does not know is not a live worker of ours.
    return null;
  }
}

/** Live worker processes per queue, every queue listed (zero included). */
export function workersPerQueue(heartbeats: readonly WorkerHeartbeat[]): ConsoleSystem['workers'] {
  return QUEUE_NAMES.map((queue) => ({
    queue,
    workers: heartbeats.filter((heartbeat) => heartbeat.queues.includes(queue)).length,
  }));
}

/**
 * Non-secret settings an operator needs while debugging (L-50). Built from an
 * allow-list: nothing that could hold a credential (URLs with passwords, keys,
 * tokens) is ever read here — key presence is reported as a boolean.
 */
export function configSummary(config: ApiConfig, settings: ConsoleSettings): ConfigEntry[] {
  const entries: [string, ConfigEntry['value']][] = [
    ['release', config.release],
    ['environment', settings.environment],
    ['logLevel', config.logLevel],
    ['database.poolMax', config.database.poolMax],
    ['http.trustedProxyHops', config.http.trustedProxyHops],
    ['http.corsOrigins', config.http.corsOrigins.length],
    ['rateLimit.exemptPrivateNetworks', config.rateLimit.exemptPrivateNetworks],
    ['permify.tenant', config.permify.tenantId],
    ['permify.timeoutMs', config.permify.timeoutMs],
    ['storage.bucket', config.storage.bucket],
    ['storage.region', config.storage.region],
    ['platform.superAdminEmails', config.superAdminEmails.size],
    ['ingest.focusOnly', settings.focusOnly],
    ['ingest.focusCountryGroup', settings.focusGroup],
    ['backfill.enabled', settings.backfillEnabled],
    ['extraction.enabled', settings.extractionEnabled],
    ['indexing.enabled', settings.indexingEnabled],
    ['harvest.projectDocuments', settings.harvestProjectDocuments],
    ['harvest.storageMaxGb', settings.documentStorageMaxGb],
    ['compliance.rfpInTor', settings.rfpInTorCompliance],
    ['models.anthropicConfigured', settings.modelAvailable],
    ['models.geminiConfigured', settings.embeddingsAvailable],
    ['sync.staleAfterMinutes', settings.staleSyncMinutes],
    ['analytics.enabled', config.posthog.key !== undefined],
  ];
  return entries.map(([key, value]) => ({ key, value }));
}

/**
 * Stored documents against the harvest's storage guard: past the limit the
 * worker fetches nothing new. Null when the figure could not be read.
 */
export function storageSummary(storedBytes: number | null, maxGb: number): ConfigEntry[] {
  const storedGb = storedBytes === null ? null : Math.round((storedBytes / 1024 ** 3) * 10) / 10;
  return [
    { key: 'harvest.storedGb', value: storedGb },
    { key: 'harvest.storageFull', value: storedGb === null ? null : storedGb >= maxGb },
  ];
}

/** `GET /v1/console/system` (L-50): dependency probes with deadlines, workers, config. */
@Injectable()
export class SystemService {
  constructor(
    @InjectDatabase() private readonly database: DatabaseHandle,
    @InjectCacheRedis() private readonly redis: Redis,
    @InjectAuthz() private readonly authz: Authz,
    @Inject(QUEUES) private readonly queues: QueueRegistry,
    @InjectConfig() private readonly config: ApiConfig,
    @InjectConsoleSettings() private readonly settings: ConsoleSettings,
    @InjectPinoLogger(SystemService.name) private readonly logger: LogSink,
  ) {}

  async status(now: Date = new Date()): Promise<ConsoleSystem> {
    const [database, redis, permify, queues, heartbeats, storedBytes] = await Promise.all([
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
      runProbe(async () => {
        // One round trip over the producer connection BullMQ uses, not the cache one.
        await this.queues.ingest.getJobCounts('waiting');
      }, PROBE_TIMEOUT_MS),
      this.heartbeats(),
      this.storedBytes(),
    ]);
    return {
      checkedAt: now.toISOString(),
      version: this.config.release,
      environment: this.settings.environment,
      checks: { database, redis, permify, queues },
      workers: workersPerQueue(heartbeats),
      config: [
        ...configSummary(this.config, this.settings),
        ...storageSummary(storedBytes, this.settings.documentStorageMaxGb),
      ],
    };
  }

  /** Bytes the stored documents take; a failed read shows as unknown, logged. */
  private async storedBytes(): Promise<number | null> {
    try {
      return await storedDocumentBytes(this.database.db);
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'could not measure stored documents');
      return null;
    }
  }

  /** Worker heartbeats (SCAN, never KEYS). A Redis failure shows as no workers, logged. */
  private async heartbeats(): Promise<WorkerHeartbeat[]> {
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
        const heartbeat = parseHeartbeat(value);
        return heartbeat === null ? [] : [heartbeat];
      });
    } catch (error) {
      this.logger.warn({ err: ensureError(error) }, 'could not read worker heartbeats');
      return [];
    }
  }
}
