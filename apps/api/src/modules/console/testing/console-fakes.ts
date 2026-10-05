import type { Executor } from '@pintell/db';
import type { EnqueuedJob, JobName, QueueName } from '@pintell/jobs';

import type { AuditEntry } from '../../../infrastructure/audit/audit.service.js';
import type { CacheTag } from '../../../infrastructure/cache/cache-keys.js';
import type { ConsoleActor } from '../shared/actor.js';
import type { ConsoleSettings } from '../shared/console-settings.js';

/**
 * Shared fakes for the console service tests. Services receive their
 * collaborators as narrow `Pick<…>` shapes, so plain objects stand in for the
 * repositories, Permify, the queues and the cache; nothing here reaches a
 * database or network.
 */

/** Never touched: fake repositories ignore the executor they are handed. */
export const TX = {} as Executor;

/** What a transaction gave its work, and whether that work finished. */
export class FakeTransactions {
  committed = 0;
  rolledBack = 0;

  readonly run = async <Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> => {
    try {
      const result = await work(TX);
      this.committed += 1;
      return result;
    } catch (error) {
      this.rolledBack += 1;
      throw error;
    }
  };
}

export class AuditRecorder {
  readonly entries: AuditEntry[] = [];

  readonly record = (entry: AuditEntry): Promise<void> => {
    this.entries.push(entry);
    return Promise.resolve();
  };

  actions(): string[] {
    return this.entries.map((entry) => entry.action);
  }
}

export class CacheRecorder {
  readonly invalidated: CacheTag[][] = [];

  readonly invalidateTags = (tags: readonly CacheTag[]): Promise<void> => {
    this.invalidated.push([...tags]);
    return Promise.resolve();
  };
}

export const actor: ConsoleActor = {
  userId: 'user_operator',
  requestId: 'req-console-1',
  client: { ip: '203.0.113.7', userAgent: 'vitest' },
};

export const NOW = new Date('2026-09-24T10:00:00.000Z');

/** A Permify failure as the client raises it. */
export class FakePermifyOutage extends Error {
  override readonly name = 'AuthzUnavailableError';
}

export function consoleSettings(overrides: Partial<ConsoleSettings> = {}): ConsoleSettings {
  return {
    environment: 'test',
    focusOnly: true,
    focusGroup: 'cis_plus',
    backfillEnabled: true,
    harvestEnabled: true,
    harvestProjectDocuments: false,
    documentStorageMaxGb: 20,
    aiClassifyEnabled: false,
    extractionEnabled: false,
    indexingEnabled: false,
    rfpInTorCompliance: true,
    modelAvailable: true,
    aiRoute: 'anthropic',
    aiGateway: null,
    embeddingsAvailable: false,
    staleSyncMinutes: 60,
    extractionDailyCapUsd: 5,
    extractionMonthlyCapUsd: 50,
    analysisDailyLimit: 20,
    ...overrides,
  };
}

export interface QueuedJob {
  readonly queue: QueueName;
  readonly name: JobName;
  readonly input: object;
}

/** A queue producer that records what was enqueued; ids are `job-<n>`. */
export class FakeJobs {
  readonly queued: QueuedJob[] = [];

  readonly enqueue = (queue: QueueName, name: JobName, input: object): Promise<EnqueuedJob> => {
    this.queued.push({ queue, name, input });
    return Promise.resolve({
      id: `job-${this.queued.length}`,
      queue,
      name,
      deduplicated: false,
    });
  };

  readonly enqueueMany = (
    queue: QueueName,
    name: JobName,
    inputs: readonly object[],
  ): Promise<EnqueuedJob[]> => Promise.all(inputs.map((input) => this.enqueue(queue, name, input)));

  named(name: JobName): object[] {
    return this.queued.filter((job) => job.name === name).map((job) => job.input);
  }
}
