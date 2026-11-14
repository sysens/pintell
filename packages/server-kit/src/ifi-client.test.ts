import { generateClientKeys } from '@ifi/sdk';
import { MockIfiServer } from '@ifi/sdk/testing';
import { describe, expect, it } from 'vitest';

import { createIfiClientFromConnection } from './ifi-client.js';
import { createLogger } from './logger.js';

const logger = createLogger({ service: 'server-kit-test', level: 'silent' });

describe('createIfiClientFromConnection', () => {
  it('builds a client from the keygen JSON that the aggregator accepts', async () => {
    const server = await MockIfiServer.create();
    const { privateKeys, registration } = await generateClientKeys();
    const clientId = server.register(registration, { scopes: ['changes:read'] });
    const client = await createIfiClientFromConnection(
      {
        baseUrl: server.baseUrl,
        clientId,
        clientKeys: JSON.stringify(privateKeys),
        serviceKeys: null,
      },
      logger,
      { fetch: server.fetch, clock: server.clock },
    );
    server.addChanges({ entity: 'notice', id: 'OP00412345', op: 'delete' });
    await expect(client.changes.head()).resolves.toMatchObject({ seq: '1' });
  });

  it('refuses keys that do not load, before anything is fetched', async () => {
    const { privateKeys } = await generateClientKeys();
    const broken = JSON.stringify({
      ...privateKeys,
      signingKey: { ...privateKeys.signingKey, d: 'AA' },
    });
    await expect(
      createIfiClientFromConnection(
        { baseUrl: 'https://ifi.test', clientId: 'pintell', clientKeys: broken, serviceKeys: null },
        logger,
      ),
    ).rejects.toThrow();
  });
});
