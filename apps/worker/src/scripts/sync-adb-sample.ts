import { randomUUID } from 'node:crypto';

import { ensureError } from '@pintell/contracts';
import { createDatabase } from '@pintell/db';
import { ObjectStore } from '@pintell/documents/storage';
import type { EnqueuedJob, JobInput, JobNameOf, QueueName } from '@pintell/jobs';
import { createLogger, createRedis } from '@pintell/server-kit';

import { loadWorkerEnv, workerSettings } from '../config/env.js';
import { RedisCacheTags } from '../infra/cache-tags.js';
import { SystemClock } from '../infra/clock.js';
import { ErrorReporter } from '../infra/error-reporter.js';
import { JobProducer } from '../infra/job-producer.js';
import { RedisLeaseStore } from '../infra/lease.js';
import { DrizzleDocumentStore } from '../processors/harvest/document-store.js';
import { DrizzleLinkStore } from '../processors/harvest/link-store.js';
import {
  CapturedFiles,
  DrizzleCapturedDocumentStore,
} from '../processors/ingest/captured-files.js';
import { FollowUpDispatcher } from '../processors/ingest/follow-ups.js';
import { ListingExtras } from '../processors/ingest/listing-extras.js';
import { DrizzleNoticeStore } from '../processors/ingest/notice-store.js';
import { NoticeWriter } from '../processors/ingest/notice-writer.js';
import { DrizzleProjectStore } from '../processors/ingest/project-store.js';
import { DrizzleSourceProjectStore } from '../processors/ingest/source-project-store.js';
import { SyncListingHandlers } from '../processors/ingest/sync-listing.handler.js';
import { DrizzleSyncRunStore } from '../processors/ingest/sync-run-store.js';
import { Upstreams } from '../processors/ingest/upstreams.js';

/**
 * `node --env-file=.env apps/worker/dist/scripts/sync-adb-sample.js [pages]`
 * — one ADB sync outside the queue: the first `pages` listing pages (default
 * 1), every CSRN on them re-read with all its tabs, files captured into
 * object storage, sectors and ADB projects mirrored, all written to the
 * configured database. The follow-up jobs a run would queue (indexing,
 * extraction) are printed, not queued, so no paid work starts. It proves the
 * adapter end to end against the live CMS; the scheduled `sync-adb` job is
 * the production path. Runs under Node: the CMS session's cookie handling
 * needs undici's own cookie parser.
 */

/** A producer that lists what would be queued instead of queueing it. */
class PlannedJobs extends JobProducer {
  readonly planned: string[] = [];

  enqueue<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    input: JobInput<N>,
  ): Promise<EnqueuedJob> {
    return this.enqueueMany(queue, name, [input]).then(([job]) => {
      if (job === undefined) {
        throw new Error(`no job planned for ${name}`);
      }
      return job;
    });
  }

  enqueueMany<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    inputs: readonly JobInput<N>[],
  ): Promise<EnqueuedJob[]> {
    this.planned.push(`${queue}/${name} ×${inputs.length}`);
    return Promise.resolve(
      inputs.map(() => ({ id: randomUUID(), queue, name, deduplicated: false })),
    );
  }
}

class LoggingReporter extends ErrorReporter {
  captureJobFailure(error: Error): void {
    process.stderr.write(`job failure: ${error.message}\n`);
  }

  captureError(error: Error): void {
    process.stderr.write(`error: ${error.message}\n`);
  }
}

async function main(pages: number): Promise<void> {
  const env = loadWorkerEnv();
  const settings = workerSettings(env);
  const logger = createLogger({ service: 'adb-sample', level: 'info' });
  const handle = createDatabase({
    url: env.DATABASE_URL,
    maxConnections: 4,
    applicationName: 'pintell-adb-sample',
  });
  const redis = createRedis(env.REDIS_URL, { purpose: 'cache', service: 'adb-sample', logger });
  try {
    const { db } = handle;
    const clock = new SystemClock();
    const jobs = new PlannedJobs();
    const objects = ObjectStore.fromConfig({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    });
    const notices = new DrizzleNoticeStore(db);
    const captured = new DrizzleCapturedDocumentStore(db);
    const documents = new DrizzleDocumentStore(db);
    const handler = new SyncListingHandlers(
      new Upstreams(settings, logger),
      notices,
      new NoticeWriter(notices, clock),
      new DrizzleSyncRunStore(db, clock),
      new FollowUpDispatcher(jobs, new LoggingReporter(), null),
      new ListingExtras(
        captured,
        new DrizzleLinkStore(db),
        documents,
        new DrizzleSourceProjectStore(db),
        new DrizzleProjectStore(db),
        jobs,
        settings,
        null,
      ),
      new CapturedFiles(captured, documents, objects, clock),
      new RedisCacheTags(redis, logger),
      clock,
      settings,
      new RedisLeaseStore(redis),
    );
    const result = await handler.adb(
      { trigger: 'operator', refreshProfiles: true, pages },
      {
        queue: 'ingest',
        name: 'sync-adb',
        jobId: `sample-${randomUUID()}`,
        requestId: randomUUID(),
        attempt: 1,
        log: logger,
        signal: new AbortController().signal,
      },
    );
    process.stdout.write(`${JSON.stringify({ result, planned: jobs.planned }, null, 2)}\n`);
  } finally {
    redis.disconnect();
    await handle.close();
  }
}

try {
  await main(Number(process.argv[2] ?? '1'));
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`ADB sample run failed: ${failure.stack ?? failure.message}\n`);
  process.exitCode = 1;
}
