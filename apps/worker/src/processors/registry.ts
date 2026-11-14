import { jobNamesOf, type QueueName } from '@pintell/jobs';
import type { Type } from '@nestjs/common';

import type { QueueProcessor } from '../runtime/handler.js';
import { EnrichModule } from './enrich/enrich.module.js';
import { ExtractModule } from './extract/extract.module.js';
import { HarvestModule } from './harvest/harvest.module.js';
import { IndexModule } from './index/index.module.js';
import { IngestModule } from './ingest/ingest.module.js';
import { MaintenanceModule } from './maintenance/maintenance.module.js';
import { MirrorModule } from './mirror/mirror.module.js';
import { NotifyModule } from './notify/notify.module.js';

/** Queue → the Nest module that provides its `QueueProcessor` (see handler.ts). */
export type ProcessorRegistry = Readonly<Partial<Record<QueueName, Type<object>>>>;

/**
 * Every queue this build can consume.
 *
 * `extract` and `index` are the AI pipeline (compliance extraction and
 * embeddings over @pintell/search): each module provides
 * `queueProcessorToken(queue)` (README, "Adding a queue").
 */
export const PROCESSOR_MODULES: ProcessorRegistry = {
  ingest: IngestModule,
  harvest: HarvestModule,
  enrich: EnrichModule,
  notify: NotifyModule,
  maintenance: MaintenanceModule,
  extract: ExtractModule,
  index: IndexModule,
  mirror: MirrorModule,
};

/** Queues whose processors belong to the AI pipeline module, not to this foundation. */
export const AI_PIPELINE_QUEUES: ReadonlySet<QueueName> = new Set<QueueName>(['extract', 'index']);

/** The process was asked to do something this build cannot: fatal at boot, never at runtime. */
export class WorkerConfigurationError extends Error {
  override readonly name = 'WorkerConfigurationError';
}

function missingModuleMessage(queue: QueueName): string {
  if (AI_PIPELINE_QUEUES.has(queue)) {
    return (
      `WORKER_QUEUES includes "${queue}", which is registered by the AI pipeline module ` +
      '(compliance extraction and embeddings), and that module is not part of this build. ' +
      `Register it in src/processors/registry.ts or remove "${queue}" from WORKER_QUEUES.`
    );
  }
  return (
    `WORKER_QUEUES includes "${queue}", but no processor module is registered for it ` +
    'in src/processors/registry.ts.'
  );
}

/**
 * The modules to load for `queues`. A queue with no registered module is a
 * configuration error reported at boot with a clear message: a worker that
 * silently consumed nothing would let the queue grow unnoticed for days.
 */
export function processorModulesFor(
  queues: readonly QueueName[],
  registry: ProcessorRegistry = PROCESSOR_MODULES,
): Type<object>[] {
  const problems: string[] = [];
  const modules = new Set<Type<object>>();
  for (const queue of queues) {
    const module = registry[queue];
    if (module === undefined) {
      problems.push(missingModuleMessage(queue));
    } else {
      modules.add(module);
    }
  }
  if (problems.length > 0) {
    throw new WorkerConfigurationError(problems.join('\n'));
  }
  return [...modules];
}

/**
 * A processor must handle every job its queue carries: a missing handler would
 * fail those jobs one by one at runtime, long after the deploy looked healthy.
 */
export function assertCompleteProcessor(expected: QueueName, processor: QueueProcessor): void {
  if (processor.queue !== expected) {
    throw new WorkerConfigurationError(
      `The processor registered for "${expected}" declares queue "${processor.queue}".`,
    );
  }
  const missing = jobNamesOf(expected).filter((name) => !processor.handlers.has(name));
  if (missing.length > 0) {
    throw new WorkerConfigurationError(
      `The "${expected}" processor has no handler for: ${missing.join(', ')}.`,
    );
  }
}
