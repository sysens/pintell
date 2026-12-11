import { createIfiClient } from '@ifi/sdk';
import { MockIfiServer } from '@ifi/sdk/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Authz } from '@pintell/authz';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../../app.module.js';
import { configureApp, fastifyAdapterOptions } from '../../http/configure-app.js';
import { AUTHZ } from '../../infrastructure/authz/authz.tokens.js';
import { DATABASE } from '../../infrastructure/database/database.module.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { QUEUES } from '../../infrastructure/queue/queue-registry.js';
import { REDIS_CACHE, REDIS_QUEUE } from '../../infrastructure/redis/redis.tokens.js';
import { MemoryKeyValueStore } from '../../testing/memory-key-value-store.js';
import { testConfig } from '../../testing/test-config.js';
import { IFI_CLIENT, IFI_EVENTS } from './ifi-webhook.service.js';
import { MirrorStatusRepository } from './mirror-status.repository.js';

// The route through the whole HTTP stack: the application/jose parser, the
// public auth mode, the body limit and the error envelope.
const config = testConfig({
  MIRROR_MODE: 'shadow',
  IFI_BASE_URL: 'https://ifi.test',
  IFI_CLIENT_ID: 'pintell',
  IFI_CLIENT_KEYS: JSON.stringify({
    signingKey: { kty: 'OKP', crv: 'Ed25519', x: 'eA', d: 'ZA' },
    encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
  }),
});

const authz: Authz = {
  tenantId: 't1',
  check: () => Promise.resolve(false),
  lookupEntityIds: () => Promise.resolve({ ids: [], continuousToken: null }),
  lookupSubjectIds: () => Promise.resolve({ ids: [], continuousToken: null }),
  writeRelationships: () => Promise.resolve({ snapToken: 'snap' }),
  deleteRelationships: () => Promise.resolve({ snapToken: 'snap' }),
  writeAttributes: () => Promise.resolve({ snapToken: 'snap' }),
  readSchemaVersion: () => Promise.resolve('schema-1'),
};

let app: NestFastifyApplication;
let server: MockIfiServer;
let clientId: string;
const queued: string[] = [];

beforeAll(async () => {
  server = await MockIfiServer.create();
  const registered = await server.registerClient({ clientId: 'pintell' });
  clientId = registered.clientId;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
    .overrideProvider(DATABASE)
    .useValue({ db: {}, sql: {}, close: () => Promise.resolve() })
    .overrideProvider(REDIS_CACHE)
    .useValue({ status: 'end' })
    .overrideProvider(REDIS_QUEUE)
    .useValue({ status: 'end' })
    .overrideProvider(QUEUES)
    .useValue({})
    .overrideProvider(AUTHZ)
    .useValue(authz)
    .overrideProvider(IFI_CLIENT)
    .useValue(createIfiClient(server.clientOptions(registered)))
    .overrideProvider(IFI_EVENTS)
    .useValue(new MemoryKeyValueStore())
    .overrideProvider(MirrorStatusRepository)
    .useValue({ announce: () => Promise.resolve() })
    .overrideProvider(JobsService)
    .useValue({
      enqueue: (_queue: string, name: string) => {
        queued.push(name);
        return Promise.resolve({ id: 'job', queue: 'mirror', name, deduplicated: false });
      },
    })
    .compile();
  app = moduleRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(fastifyAdapterOptions(config)),
    { logger: false },
  );
  await configureApp(app, config);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('POST /v1/webhooks/feed', () => {
  it('takes a sealed delivery without a session and answers 204', async () => {
    const delivery = await server.webhookDelivery(clientId, {
      eventId: 'evt-http',
      type: 'changes.available',
      latestSeq: '7',
    });
    const response = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/feed',
      headers: delivery.headers,
      payload: delivery.body,
    });
    expect(response.statusCode).toBe(204);
    expect(queued).toEqual(['mirror-pull']);
  });

  it('answers 401 in the error envelope to a forged body', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/feed',
      headers: { 'content-type': 'application/jose' },
      payload: 'eyJhbGciOiJub25lIn0.e30.',
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: 'webhook_invalid', status: 401 } });
  });

  it('refuses a body larger than a webhook can be, and jose bodies anywhere else', async () => {
    const tooLarge = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/feed',
      headers: { 'content-type': 'application/jose' },
      payload: 'x'.repeat(70_000),
    });
    expect(tooLarge.json()).toMatchObject({ error: { code: 'payload_too_large', status: 413 } });
    const elsewhere = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers: { 'content-type': 'application/jose' },
      payload: 'abc',
    });
    expect(elsewhere.json()).toMatchObject({
      error: { code: 'unsupported_media_type', status: 415 },
    });
  });
});
