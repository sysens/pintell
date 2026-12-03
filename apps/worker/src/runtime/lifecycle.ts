import type { DatabaseHandle } from '@pintell/db';
import { RADAR_RULES_VERSION } from '@pintell/domain/radar';
import type { QueueName } from '@pintell/jobs';
import { type Analytics, closeRedis, type Logger } from '@pintell/server-kit';
import { proxyTransport } from '@pintell/sources/ebrd';
import { Inject, Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';

import type { WorkerSettings } from '../config/env.js';
import { ErrorReporter } from '../infra/error-reporter.js';
import { JobsService } from '../infra/job-producer.js';
import { LeaseStore } from '../infra/lease.js';
import {
  ANALYTICS,
  DATABASE_HANDLE,
  LOGGER,
  REDIS_CACHE,
  REDIS_QUEUE,
  WORKER_SETTINGS,
} from '../infra/tokens.js';
import { hasStaleRadars } from '../processors/radar/radar-writes.js';
import { assertCompleteProcessor } from '../processors/registry.js';
import { mirrorIsEmpty, runBootstrapSync } from './bootstrap-sync.js';
import { QueueConsumer } from './consumer.js';
import { type QueueProcessor, queueProcessorToken } from './handler.js';
import { HealthServer, type LivenessState, livenessResponse } from './health-server.js';
import { HeartbeatWriter, workerInstanceId } from './heartbeat.js';
import { withIngestSwitch } from './ingest-switch.js';
import { JobRunner } from './job-runner.js';
import { runRadarRulesSweep } from './radar-rules-sweep.js';
import { planSchedules } from './schedule-policy.js';
import { applySchedulePlan } from './schedules.js';
import { runShutdown, type ShutdownReport } from './shutdown.js';

/**
 * Starts and stops the process in a fixed order. Start: resolve and verify
 * every consumed queue's processor, register schedulers, queue the first sync
 * of an empty mirror, start consuming, heartbeat, liveness. Stop: report 503,
 * drop the heartbeat, drain the workers, then close what they wrote through
 * (queues, Redis, the pool).
 */
@Injectable()
export class WorkerLifecycle {
  readonly #consumer: QueueConsumer;
  readonly #heartbeat: HeartbeatWriter;
  readonly #health: HealthServer;
  #state: LivenessState = 'starting';
  #stopping: Promise<ShutdownReport> | null = null;

  constructor(
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(REDIS_QUEUE) private readonly queueRedis: Redis,
    @Inject(REDIS_CACHE) private readonly cacheRedis: Redis,
    @Inject(DATABASE_HANDLE) private readonly database: DatabaseHandle,
    @Inject(ANALYTICS) private readonly analytics: Analytics,
    private readonly jobs: JobsService,
    private readonly leases: LeaseStore,
    reporter: ErrorReporter,
    private readonly moduleRef: ModuleRef,
  ) {
    const runner = new JobRunner(logger, reporter, {
      ping: async () => {
        await database.db.execute(sql`select 1`);
      },
    });
    this.#consumer = new QueueConsumer(queueRedis, runner, logger);
    this.#heartbeat = new HeartbeatWriter({
      store: cacheRedis,
      logger,
      instanceId: workerInstanceId(),
      release: settings.release,
      queues: settings.queues,
    });
    this.#health = new HealthServer(settings.healthPort, () =>
      livenessResponse(this.#liveness(), settings.release, settings.queues),
    );
  }

  async start(): Promise<void> {
    const processors = this.settings.queues.map((queue) => this.#processor(queue));
    const plan = planSchedules(this.settings.queues, this.settings.features);
    await applySchedulePlan(
      plan,
      (queue) => this.jobs.queue(queue),
      this.logger,
      this.settings.tunables.schedules,
    );
    await runBootstrapSync(
      {
        features: this.settings.features,
        queues: this.settings.queues,
        mirrorIsEmpty: () => mirrorIsEmpty(this.database.db),
        lease: this.leases,
        jobs: this.jobs,
      },
      this.logger,
    );
    await runRadarRulesSweep(
      {
        features: this.settings.features,
        queues: this.settings.queues,
        rulesVersion: RADAR_RULES_VERSION,
        hasStaleRadars: () => hasStaleRadars(this.database.db, RADAR_RULES_VERSION),
        lease: this.leases,
        jobs: this.jobs,
      },
      this.logger,
    );
    this.#consumer.start(processors);
    await this.#heartbeat.start();
    await this.#health.listen();
    this.#state = 'ok';
    this.logger.info(
      {
        queues: this.settings.queues,
        release: this.settings.release,
        heartbeat: this.#heartbeat.key,
        healthPort: this.settings.healthPort,
        ebrd: {
          authentication: this.settings.ebrdCredentials === undefined ? 'public' : 'configured',
          transport: proxyTransport(this.settings.proxy),
        },
      },
      'worker started',
    );
  }

  /** Idempotent: a second signal waits for the shutdown already in progress. */
  stop(reason: string): Promise<ShutdownReport> {
    this.#stopping ??= this.#stop(reason);
    return this.#stopping;
  }

  async #stop(reason: string): Promise<ShutdownReport> {
    this.#state = 'shutting_down';
    this.logger.info({ reason, timeoutMs: this.settings.shutdownTimeoutMs }, 'worker stopping');
    return runShutdown(
      [
        { name: 'heartbeat', run: () => this.#heartbeat.stop() },
        {
          name: 'workers',
          run: async () => {
            const outcome = await this.#consumer.stop(this.settings.shutdownTimeoutMs);
            this.logger.info({ outcome }, 'queue workers stopped');
          },
        },
        { name: 'health', run: () => this.#health.close() },
        { name: 'queues', run: () => this.jobs.close() },
        { name: 'redis-queue', run: () => closeRedis(this.queueRedis).then(() => undefined) },
        { name: 'redis-cache', run: () => closeRedis(this.cacheRedis).then(() => undefined) },
        { name: 'database', run: () => this.database.close() },
        { name: 'analytics', run: () => this.analytics.shutdown(5000) },
      ],
      this.logger,
    );
  }

  #liveness(): LivenessState {
    if (this.#state !== 'ok') {
      return this.#state;
    }
    return this.#consumer.healthy() ? 'ok' : 'degraded';
  }

  #processor(queue: QueueName): QueueProcessor {
    const processor = this.moduleRef.get<QueueProcessor>(queueProcessorToken(queue), {
      strict: false,
    });
    assertCompleteProcessor(queue, processor);
    return withIngestSwitch(processor, this.settings.features);
  }
}
