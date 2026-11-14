import {
  createIfiClient,
  type FetchLike,
  type IfiClient,
  type IfiClock,
  type LogFields,
  parseClientPrivateKeys,
} from '@ifi/sdk';
import { z } from 'zod';

import { type IfiConnection, servicePublicJwkSchema } from './env/mirror.js';
import type { Logger } from './logger.js';

export type { IfiClient } from '@ifi/sdk';

const serviceKeysSchema = z.array(servicePublicJwkSchema).min(1);

/**
 * The IFI Aggregator client both apps use (docs/MIRROR.md), built from the
 * validated connection. The private keys are parsed strictly by the SDK here,
 * at boot: a key that does not load stops the process instead of failing the
 * first pull or webhook. Nothing is fetched yet: an aggregator that is down
 * must not keep Pintell from starting. The SDK logs operational events only
 * (never tokens, keys or bodies) and they go to the app's own logger.
 */
export async function createIfiClientFromConnection(
  connection: IfiConnection,
  logger: Logger,
  /** Tests route the client to `@ifi/sdk/testing`'s in-process API. */
  transport: { readonly fetch?: FetchLike; readonly clock?: IfiClock } = {},
): Promise<IfiClient> {
  const keys = await parseClientPrivateKeys(connection.clientKeys);
  const serviceKeys =
    connection.serviceKeys === null
      ? undefined
      : serviceKeysSchema.parse(JSON.parse(connection.serviceKeys));
  const log = logger.child({ component: 'ifi-sdk' });
  return createIfiClient({
    baseUrl: connection.baseUrl,
    clientId: connection.clientId,
    ...keys,
    ...(serviceKeys === undefined ? {} : { serviceKeys }),
    ...transport,
    logger: {
      debug: (message: string, fields?: LogFields) => {
        log.debug({ ...fields }, message);
      },
      warn: (message: string, fields?: LogFields) => {
        log.warn({ ...fields }, message);
      },
    },
  });
}
