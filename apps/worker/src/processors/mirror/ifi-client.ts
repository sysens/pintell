import { createIfiClientFromConnection, type IfiClient, type Logger } from '@pintell/server-kit';
import type { Provider } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { LOGGER, WORKER_SETTINGS } from '../../infra/tokens.js';

/** `IfiClient | null`: the IFI Aggregator client, null while MIRROR_MODE is off. */
export const IFI_CLIENT = Symbol('IfiClient');

/**
 * Built when the mirror queue's module loads; keys that do not parse fail the
 * boot (server-kit's factory), an unreachable aggregator does not.
 */
export const ifiClientProvider: Provider = {
  provide: IFI_CLIENT,
  inject: [WORKER_SETTINGS, LOGGER],
  useFactory: async (settings: WorkerSettings, logger: Logger): Promise<IfiClient | null> => {
    const { connection } = settings.mirror;
    return connection === null ? null : createIfiClientFromConnection(connection, logger);
  },
};
