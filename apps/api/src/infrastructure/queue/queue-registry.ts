import { type AnyJobPayload, type QueueName, queueOptions } from '@pintell/jobs';
import type { Redis } from '@pintell/server-kit';
import { Queue } from 'bullmq';

/** Token of the `QueueRegistry`: one producer `Queue` per queue in @pintell/jobs. */
export const QUEUES = Symbol('QUEUES');

export type JobQueueInstance = Queue<AnyJobPayload, void>;
export type QueueRegistry = Readonly<Record<QueueName, JobQueueInstance>>;

/**
 * Producer queues share the fail-fast connection: with Redis down an enqueue fails
 * within milliseconds and the request answers 503, instead of hanging on BullMQ's
 * offline queue. The worker owns consumers and schedulers.
 */
export function createQueueRegistry(
  connection: Redis,
  onError: (queue: QueueName, error: Error) => void,
): QueueRegistry {
  const queue = (name: QueueName): JobQueueInstance => {
    const instance = new Queue<AnyJobPayload, void>(name, { connection, ...queueOptions(name) });
    // Without a listener BullMQ prints connection errors with console.error,
    // bypassing the structured log.
    instance.on('error', (error) => {
      onError(name, error);
    });
    return instance;
  };
  return {
    ingest: queue('ingest'),
    harvest: queue('harvest'),
    extract: queue('extract'),
    index: queue('index'),
    enrich: queue('enrich'),
    notify: queue('notify'),
    maintenance: queue('maintenance'),
    mirror: queue('mirror'),
  };
}
