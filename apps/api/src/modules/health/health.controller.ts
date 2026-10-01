import { Controller, Get, Header, SerializeOptions } from '@nestjs/common';
import { z } from 'zod';

import { Public } from '../../common/auth/auth.decorators.js';
import { AppError } from '../../common/errors/app-error.js';
import { SkipRateLimit } from '../../common/rate-limit/rate-limit.policies.js';
import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { LifecycleService } from '../../infrastructure/lifecycle/lifecycle.module.js';
import { type Readiness, readinessSchema } from './readiness.js';
import { ReadinessService } from './readiness.service.js';

const livenessSchema = z.object({ status: z.literal('ok'), release: z.string() });
type Liveness = z.infer<typeof livenessSchema>;

/**
 * Orchestrator probes (L-50). Public and never rate limited: liveness must not
 * depend on Redis, and the deploy check reads `release` to confirm the new build
 * is the one answering.
 */
@Controller('health')
@Public()
@SkipRateLimit()
export class HealthController {
  constructor(
    private readonly readiness: ReadinessService,
    private readonly lifecycle: LifecycleService,
    @InjectConfig() private readonly config: ApiConfig,
  ) {}

  /** The process is up and serving; nothing else is checked. */
  @Get('live')
  @Header('cache-control', 'no-store')
  @SerializeOptions({ schema: livenessSchema })
  live(): Liveness {
    return { status: 'ok', release: this.config.release };
  }

  /** PostgreSQL, Redis and Permify answer; 503 (error envelope) when any does not. */
  @Get('ready')
  @Header('cache-control', 'no-store')
  @SerializeOptions({ schema: readinessSchema })
  async ready(): Promise<Readiness> {
    if (this.lifecycle.draining) {
      throw new AppError('service_unavailable', 503, 'The server is shutting down.');
    }
    const readiness = await this.readiness.check();
    if (readiness.status === 'down') {
      throw new AppError('service_unavailable', 503, undefined, { retryAfterSeconds: 5 });
    }
    return readiness;
  }
}
