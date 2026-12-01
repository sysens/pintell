import {
  type EnqueuedJob,
  type EnqueueOptions,
  JOB_DEFINITIONS,
  type JobInput,
  type JobName,
  type JobNameOf,
  type QueueName,
} from '@pintell/jobs';
import { createLogger, type Logger } from '@pintell/server-kit';
import { PLAIN_OPPORTUNITY, type SourceNotice } from '@pintell/sources';

import type { FeatureFlags, WorkerSettings } from '../config/env.js';
import type { MirrorSettings } from '../config/mirror-settings.js';
import { type WorkerTunables, workerTunables } from '../config/tunables.js';
import { type CacheTag, CacheTags } from '../infra/cache-tags.js';
import { Clock } from '../infra/clock.js';
import { ErrorReporter, type JobFailureContext } from '../infra/error-reporter.js';
import { JobProducer } from '../infra/job-producer.js';
import { LeaseStore } from '../infra/lease.js';
import type { JobContext } from '../runtime/handler.js';

/** Test doubles shared by the colocated tests. Excluded from the build. */

export function silentLogger(): Logger {
  return createLogger({ service: 'worker-test', level: 'silent' });
}

export class FixedClock extends Clock {
  constructor(public current: Date) {
    super();
  }

  now(): Date {
    return new Date(this.current.getTime());
  }
}

export const TEST_FEATURES: FeatureFlags = {
  schedules: true,
  initialSync: true,
  ingestFocusOnly: true,
  focusCountryGroup: 'cis_plus',
  adbSync: true,
  ebrdSync: true,
  ebrdFiles: false,
  aiibSync: true,
  backfill: true,
  harvest: true,
  aiClassify: false,
  enrichmentAi: false,
  extraction: false,
  rfpInTorCompliance: true,
  indexing: false,
  radar: true,
  ingest: true,
  mirror: 'off',
};

/** The mirror as shipped: off, with the default limits. */
export const TEST_MIRROR: MirrorSettings = {
  mode: 'off',
  connection: null,
  batchLimit: 200,
  seedPageLimit: 50,
  runBudgetMs: 90_000,
  eagerBytesLimit: 25,
  seedSince: null,
};

/** The shipped values: nothing tuned. */
export const TEST_TUNABLES: WorkerTunables = workerTunables({});

export function testSettings(
  features: Partial<FeatureFlags> = {},
  tunables: WorkerTunables = TEST_TUNABLES,
): WorkerSettings {
  return {
    release: 'test-release',
    environment: 'test',
    queues: ['ingest', 'harvest', 'enrich', 'notify', 'maintenance'],
    healthPort: 0,
    shutdownTimeoutMs: 1000,
    consoleUrl: 'https://console.example.test',
    userAgent: 'PintellTest/1.0',
    adbBrowser: { enabled: false, cmsClearance: false, python: 'python' },
    features: { ...TEST_FEATURES, ...features },
    tunables,
    mirror: TEST_MIRROR,
  };
}

export function testContext(overrides: Partial<JobContext> = {}): JobContext {
  return {
    queue: 'ingest',
    name: 'sync-worldbank',
    jobId: 'job-1',
    requestId: 'request-1',
    attempt: 1,
    log: silentLogger(),
    signal: new AbortController().signal,
    ...overrides,
  };
}

export interface EnqueueCall {
  readonly queue: QueueName;
  readonly name: JobName;
  readonly inputs: readonly object[];
  readonly options: EnqueueOptions;
}

/** Records every enqueue, after validating it exactly as the real producer would. */
export class RecordingJobProducer extends JobProducer {
  readonly calls: EnqueueCall[] = [];
  failWith: Error | null = null;

  enqueue<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    input: JobInput<N>,
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob> {
    return this.enqueueMany(queue, name, [input], options).then((jobs) => {
      const [job] = jobs;
      if (job === undefined) {
        throw new Error('no job recorded');
      }
      return job;
    });
  }

  enqueueMany<Q extends QueueName, N extends JobNameOf<Q>>(
    queue: Q,
    name: N,
    inputs: readonly JobInput<N>[],
    options: EnqueueOptions = {},
  ): Promise<EnqueuedJob[]> {
    if (this.failWith !== null) {
      return Promise.reject(this.failWith);
    }
    for (const input of inputs) {
      JOB_DEFINITIONS[name].payload.parse(input);
    }
    this.calls.push({ queue, name, inputs: [...inputs], options });
    return Promise.resolve(
      inputs.map((_input, index) => ({
        id: `${name}-${this.calls.length}-${index}`,
        queue,
        name,
        deduplicated: false,
      })),
    );
  }

  named(name: JobName): EnqueueCall[] {
    return this.calls.filter((call) => call.name === name);
  }
}

export class RecordingCacheTags extends CacheTags {
  readonly bumped: CacheTag[] = [];

  bump(tag: CacheTag): Promise<boolean> {
    this.bumped.push(tag);
    return Promise.resolve(true);
  }
}

/** Leases in memory: one holder per key, as Redis keeps them. */
export class MemoryLeaseStore extends LeaseStore {
  readonly holders = new Map<string, string>();
  /** Every key ever acquired, in order. */
  readonly taken: string[] = [];
  #issued = 0;

  acquire(key: string): Promise<string | null> {
    if (this.holders.has(key)) {
      return Promise.resolve(null);
    }
    this.#issued += 1;
    const token = `lease-${String(this.#issued)}`;
    this.holders.set(key, token);
    this.taken.push(key);
    return Promise.resolve(token);
  }

  renew(key: string, token: string): Promise<boolean> {
    return Promise.resolve(this.holders.get(key) === token);
  }

  release(key: string, token: string): Promise<void> {
    if (this.holders.get(key) === token) {
      this.holders.delete(key);
    }
    return Promise.resolve();
  }
}

export class RecordingReporter extends ErrorReporter {
  readonly jobs: { error: Error; context: JobFailureContext }[] = [];
  readonly errors: { error: Error; tags: Readonly<Record<string, string>> }[] = [];

  captureJobFailure(error: Error, context: JobFailureContext): void {
    this.jobs.push({ error, context });
  }

  captureError(error: Error, tags: Readonly<Record<string, string>>): void {
    this.errors.push({ error, tags });
  }
}

const BLANK_CONTACT = {
  name: '',
  organization: '',
  email: '',
  phone: '',
  address: '',
  country: '',
  webUrl: '',
};

/** A World Bank notice with every field present and neutral; override what a test is about. */
export function sourceNotice(overrides: Partial<SourceNotice> = {}): SourceNotice {
  return {
    id: 'OP00000001',
    source: 'worldbank',
    noticeType: 'Request for Expression of Interest',
    noticeStatus: 'Published',
    language: 'English',
    title: 'Consulting services for road supervision',
    description: 'Consulting services for road supervision',
    noticeDate: '2026-09-01',
    submissionDate: null,
    deadlineDate: '2026-10-15',
    deadlineTimeRaw: '17:00',
    deadlineTimeZoneHint: null,
    countries: ['Uzbekistan'],
    country: 'Uzbekistan',
    projectId: 'P123456',
    projectName: 'Regional Roads Project',
    bidReference: 'UZ-RRP-001',
    procurementGroup: 'CS',
    procurementMethodCode: 'QCBS',
    procurementMethodName: 'Quality And Cost-Based Selection',
    contact: BLANK_CONTACT,
    bodyHtml: '<p>The Ministry invites eligible consulting firms to express interest.</p>',
    bodyText: null,
    estimatedValue: null,
    categoryHint: null,
    audienceHint: null,
    opportunity: PLAIN_OPPORTUNITY,
    attachments: [],
    sourceUrl: null,
    listingHash: null,
    contentHash: 'hash-1',
    rawPayload: { id: 'OP00000001' },
    ...overrides,
  };
}
