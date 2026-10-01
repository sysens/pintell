import { setTimeout as sleep } from 'node:timers/promises';

import {
  type BeforeApplicationShutdown,
  Global,
  Injectable,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { flush as flushSentry } from '@sentry/nestjs';
import { InjectPinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import type { LogSink } from '../../common/logging/log-sink.js';

/**
 * Graceful shutdown, in Nest's hook order:
 *
 * 1. `beforeApplicationShutdown` (on SIGTERM): readiness starts answering 503 while
 *    requests are still served for `SHUTDOWN_DRAIN_MS`, so the load balancer
 *    stops routing here first; then open streams are told to finish.
 * 2. Nest closes the HTTP listener and waits for in-flight requests.
 * 3. `onApplicationShutdown`: pools and clients close (each in its own module),
 *    and buffered Sentry events are sent.
 */
@Injectable()
export class LifecycleService implements BeforeApplicationShutdown, OnApplicationShutdown {
  private readonly shutdown = new AbortController();
  private isDraining = false;

  constructor(
    @InjectConfig() private readonly config: ApiConfig,
    @InjectPinoLogger(LifecycleService.name) private readonly logger: LogSink,
  ) {}

  /** True from the first shutdown signal on; readiness reports 503. */
  get draining(): boolean {
    return this.isDraining;
  }

  /**
   * Aborts when the process is about to stop. Long-lived responses (SSE) end on it,
   * so they do not hold the listener open past the orchestrator's grace period.
   */
  get shutdownSignal(): AbortSignal {
    return this.shutdown.signal;
  }

  async beforeApplicationShutdown(signal?: string): Promise<void> {
    this.isDraining = true;
    const drainMs = this.config.http.shutdownDrainMs;
    // Only a process signal comes from the orchestrator; `app.close()` in tests and
    // scripts has no load balancer to wait for.
    if (signal !== undefined && drainMs > 0) {
      this.logger.info({ signal, drainMs }, 'draining before shutdown');
      await sleep(drainMs);
    }
    this.shutdown.abort(new Error('server shutting down'));
  }

  async onApplicationShutdown(): Promise<void> {
    await flushSentry(2000);
  }
}

@Global()
@Module({ providers: [LifecycleService], exports: [LifecycleService] })
export class LifecycleModule {}
