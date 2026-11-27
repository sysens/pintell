import { ObjectStore } from '@pintell/documents/storage';
import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

import { Clock } from '../../infra/clock.js';
import { ErrorReporter } from '../../infra/error-reporter.js';
import { JobProducer } from '../../infra/job-producer.js';
import { LeaseStore } from '../../infra/lease.js';
import {
  CLAUDE_CLIENT,
  CLAUDE_ROUTE,
  DATABASE,
  REDIS_CACHE,
  WORKER_SETTINGS,
} from '../../infra/tokens.js';
import { type QueueProcessor, queueProcessorToken } from '../../runtime/handler.js';
import {
  FixedClock,
  MemoryLeaseStore,
  RecordingJobProducer,
  RecordingReporter,
  testContext,
  testSettings,
} from '../../testing/fakes.js';
import { objectStore } from '../index/__fixtures__/index-fakes.js';
import { IndexModule } from '../index/index.module.js';
import { assertCompleteProcessor } from '../registry.js';
import { ExtractModule } from './extract.module.js';

/** What InfraModule provides globally, as inert doubles: nothing connects. */
@Global()
@Module({
  providers: [
    { provide: DATABASE, useValue: {} },
    { provide: REDIS_CACHE, useValue: {} },
    { provide: CLAUDE_CLIENT, useValue: null },
    { provide: CLAUDE_ROUTE, useValue: 'none' },
    { provide: WORKER_SETTINGS, useValue: testSettings() },
    { provide: Clock, useValue: new FixedClock(new Date('2026-09-24T08:00:00.000Z')) },
    { provide: JobProducer, useValue: new RecordingJobProducer() },
    { provide: ErrorReporter, useValue: new RecordingReporter() },
    { provide: ObjectStore, useValue: objectStore(new Map()) },
    { provide: LeaseStore, useValue: new MemoryLeaseStore() },
  ],
  exports: [
    DATABASE,
    REDIS_CACHE,
    CLAUDE_CLIENT,
    CLAUDE_ROUTE,
    WORKER_SETTINGS,
    Clock,
    JobProducer,
    ErrorReporter,
    ObjectStore,
    LeaseStore,
  ],
})
class FakeInfraModule {}

describe('AI pipeline modules', () => {
  it('resolve every provider and handle every job of their queues', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [FakeInfraModule, ExtractModule, IndexModule],
    }).compile();
    for (const queue of ['extract', 'index'] as const) {
      const processor = moduleRef.get<QueueProcessor>(queueProcessorToken(queue), {
        strict: false,
      });
      expect(() => {
        assertCompleteProcessor(queue, processor);
      }).not.toThrow();
    }
    const extract = moduleRef.get<QueueProcessor>(queueProcessorToken('extract'), {
      strict: false,
    });
    const handler = extract.handlers.get('extract-pending');
    await expect(
      handler?.({}, testContext({ queue: 'extract', name: 'extract-pending' })),
    ).resolves.toEqual({ enabled: false });
    await moduleRef.close();
  });
});
