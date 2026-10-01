import {
  Global,
  Injectable,
  Module,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Authz, consoleModulePlatformTuples, createAuthz } from '@pintell/authz';
import { ensureError } from '@pintell/contracts';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';
import { AUTHZ, InjectAuthz } from './authz.tokens.js';
import { PermissionsService } from './permissions.service.js';

const RETRY_INTERVAL_MS = 30_000;

/**
 * Links every console module to the platform (`console_module:<m>#platform@platform:pintell`)
 * so `platform.administer` opens it; without these tuples a super-admin sees no
 * console screen. Writing an existing tuple is a no-op, so this runs on every boot
 * (a newly added module is linked by the next deploy). A Permify outage at boot
 * does not stop the API: readiness reports it, and the write is retried until it
 * succeeds.
 */
@Injectable()
export class ConsoleModuleTuplesWriter implements OnApplicationBootstrap, OnApplicationShutdown {
  private retryTimer: NodeJS.Timeout | undefined;

  constructor(
    @InjectAuthz() private readonly authz: Authz,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(ConsoleModuleTuplesWriter.name);
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.write();
  }

  onApplicationShutdown(): void {
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private async write(): Promise<void> {
    try {
      await this.authz.writeRelationships(consoleModulePlatformTuples());
      this.logger.info({}, 'console module tuples written');
    } catch (error) {
      this.logger.error(
        { err: ensureError(error), retryInMs: RETRY_INTERVAL_MS },
        'could not write console module tuples',
      );
      this.retryTimer = setTimeout(() => void this.write(), RETRY_INTERVAL_MS);
      // A pending retry must never keep a stopping process alive.
      this.retryTimer.unref();
    }
  }
}

@Global()
@Module({
  providers: [
    {
      provide: AUTHZ,
      inject: [API_CONFIG],
      // The gRPC channel connects lazily, on the first call.
      useFactory: (config: ApiConfig): Authz => createAuthz(config.permify),
    },
    PermissionsService,
    ConsoleModuleTuplesWriter,
  ],
  exports: [AUTHZ, PermissionsService],
})
export class AuthzModule {}
