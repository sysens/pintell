import { Global, Module } from '@nestjs/common';
import { type ClerkClient, createClerkClient } from '@clerk/backend';
import { PinoLogger } from 'nestjs-pino';

import type { ApiConfig } from '../../config/api-config.js';
import { API_CONFIG } from '../../config/config.module.js';
import { CLERK_CLIENT, ClerkBackendDirectory, ClerkDirectory } from './clerk-directory.js';
import { ClerkSessionVerifier, SessionVerifier } from './session-verifier.js';
import { fetchClerkSigningKeys, SigningKeyCache, SigningKeys } from './signing-keys.js';

@Global()
@Module({
  providers: [
    {
      provide: CLERK_CLIENT,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig): ClerkClient =>
        createClerkClient({
          secretKey: config.clerk.secretKey,
          publishableKey: config.clerk.publishableKey,
          // Server-side telemetry would report our traffic patterns to Clerk.
          telemetry: { disabled: true },
        }),
    },
    {
      provide: SigningKeys,
      inject: [API_CONFIG, PinoLogger],
      // Never read when CLERK_JWT_KEY is set: the verifier uses the configured key.
      useFactory: (config: ApiConfig, logger: PinoLogger): SigningKeys => {
        logger.setContext(SigningKeyCache.name);
        return new SigningKeyCache(
          (signal) => fetchClerkSigningKeys(config.clerk.secretKey, signal),
          logger,
        );
      },
    },
    { provide: SessionVerifier, useClass: ClerkSessionVerifier },
    { provide: ClerkDirectory, useClass: ClerkBackendDirectory },
  ],
  exports: [CLERK_CLIENT, SessionVerifier, ClerkDirectory],
})
export class ClerkModule {}
