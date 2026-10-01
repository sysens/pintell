import { Inject } from '@nestjs/common';

/**
 * Cache connection: lazy, 1 s command timeout. Used for the response cache, rate
 * limits, webhook idempotency, locks and heartbeats — anything on the request path
 * that must degrade quickly when Redis is slow.
 */
export const REDIS_CACHE = Symbol('REDIS_CACHE');
/** Queue producer connection: fail-fast (no offline queue), used by BullMQ `Queue`s. */
export const REDIS_QUEUE = Symbol('REDIS_QUEUE');

export const InjectCacheRedis = (): PropertyDecorator & ParameterDecorator => Inject(REDIS_CACHE);
export const InjectQueueRedis = (): PropertyDecorator & ParameterDecorator => Inject(REDIS_QUEUE);
