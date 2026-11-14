import { ensureError } from '@pintell/contracts';
import { jobNamesOf } from '@pintell/jobs';
import { Module } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import type { BoundHandler, QueueProcessor } from '../runtime/handler.js';
import {
  AI_PIPELINE_QUEUES,
  assertCompleteProcessor,
  PROCESSOR_MODULES,
  type ProcessorRegistry,
  processorModulesFor,
  WorkerConfigurationError,
} from './registry.js';

@Module({})
class FakeExtractModule {}

const noop: BoundHandler = () => Promise.resolve({});

/** A build without the AI pipeline, as the foundation shipped. */
const FOUNDATION: ProcessorRegistry = {
  ingest: PROCESSOR_MODULES.ingest,
  harvest: PROCESSOR_MODULES.harvest,
  enrich: PROCESSOR_MODULES.enrich,
  notify: PROCESSOR_MODULES.notify,
  maintenance: PROCESSOR_MODULES.maintenance,
};

describe('processorModulesFor', () => {
  it('registers every queue, the AI pipeline included', () => {
    expect(Object.keys(PROCESSOR_MODULES).sort()).toEqual([
      'enrich',
      'extract',
      'harvest',
      'index',
      'ingest',
      'maintenance',
      'mirror',
      'notify',
    ]);
    expect([...AI_PIPELINE_QUEUES].sort()).toEqual(['extract', 'index']);
    expect(processorModulesFor(['extract', 'index'])).toEqual([
      PROCESSOR_MODULES.extract,
      PROCESSOR_MODULES.index,
    ]);
  });

  it('returns one module per consumed queue', () => {
    const modules = processorModulesFor(['ingest', 'notify']);
    expect(modules).toEqual([PROCESSOR_MODULES.ingest, PROCESSOR_MODULES.notify]);
  });

  it('refuses extract/index without the AI pipeline module, naming who registers them', () => {
    expect(() => processorModulesFor(['ingest', 'extract'], FOUNDATION)).toThrow(
      WorkerConfigurationError,
    );
    expect(() => processorModulesFor(['index'], FOUNDATION)).toThrow(
      /registered by the AI pipeline module/,
    );
  });

  it('lists every unregistered queue at once', () => {
    let message = '';
    try {
      processorModulesFor(['extract', 'index', 'notify'], { notify: PROCESSOR_MODULES.notify });
    } catch (caught) {
      message = ensureError(caught).message;
    }
    expect(message).toContain('"extract"');
    expect(message).toContain('"index"');
    expect(message).not.toContain('"notify"');
  });

  it('accepts a queue once its module is registered (the one-entry extension point)', () => {
    const registry = { ...FOUNDATION, extract: FakeExtractModule };
    expect(processorModulesFor(['extract'], registry)).toEqual([FakeExtractModule]);
  });

  it('reports a queue with no module outside the AI pipeline plainly', () => {
    expect(() => processorModulesFor(['maintenance'], {})).toThrow(
      /no processor module is registered/,
    );
  });
});

describe('assertCompleteProcessor', () => {
  const complete = (queue: 'notify'): QueueProcessor => ({
    queue,
    handlers: new Map(jobNamesOf(queue).map((name) => [name, noop])),
  });

  it('accepts a processor handling every job of its queue', () => {
    expect(() => {
      assertCompleteProcessor('notify', complete('notify'));
    }).not.toThrow();
  });

  it('refuses a processor missing a handler, naming the job', () => {
    const partial: QueueProcessor = {
      queue: 'notify',
      handlers: new Map([['saved-search-digest', noop]]),
    };
    expect(() => {
      assertCompleteProcessor('notify', partial);
    }).toThrow(/operator-new-organization/);
  });

  it('refuses a processor registered under the wrong queue', () => {
    expect(() => {
      assertCompleteProcessor('harvest', complete('notify'));
    }).toThrow(/declares queue "notify"/);
  });
});
