import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Authz } from '@pintell/authz';
import { apiErrorSchema } from '@pintell/contracts';
import { isRequestId } from '@pintell/server-kit';
import { Webhook } from 'svix';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Readable } from 'node:stream';

import { AppModule } from './app.module.js';
import { silentLog } from './common/logging/log-sink.js';
import { configureApp, fastifyAdapterOptions } from './http/configure-app.js';
import { AUTHZ } from './infrastructure/authz/authz.tokens.js';
import { DATABASE } from './infrastructure/database/database.module.js';
import { QUEUES } from './infrastructure/queue/queue-registry.js';
import { REDIS_CACHE, REDIS_QUEUE } from './infrastructure/redis/redis.tokens.js';
import { OBJECT_STORE } from './infrastructure/storage/storage.module.js';
import { SourceLogosRepository } from './modules/sources/source-logos.repository.js';
import { WEBHOOK_IDEMPOTENCY } from './modules/webhooks/clerk-webhook.service.js';
import { WebhookIdempotency } from './modules/webhooks/webhook-idempotency.js';
import { MemoryKeyValueStore } from './testing/memory-key-value-store.js';
import { TEST_WEBHOOK_SECRET, testConfig } from './testing/test-config.js';

const config = testConfig();

/** Permify that knows nothing and allows nothing; bootstrap writes succeed. */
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

/** ADB's logo is stored; no other bank's is yet. */
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1H0z"/></svg>';
const logos = {
  find: (source: string) =>
    Promise.resolve(
      source === 'adb' ? { storageKey: 'logos/adb/x.svg', contentType: 'image/svg+xml' } : null,
    ),
};
const objects = {
  getObjectStream: () =>
    Promise.resolve({ body: Readable.from([LOGO]), size: LOGO.length, contentType: null }),
};

let app: NestFastifyApplication;

beforeAll(async () => {
  // Every client that would open a socket is replaced; the rest of the graph is real.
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
    .overrideProvider(SourceLogosRepository)
    .useValue(logos)
    .overrideProvider(OBJECT_STORE)
    .useValue(objects)
    .overrideProvider(WEBHOOK_IDEMPOTENCY)
    .useValue(new WebhookIdempotency(new MemoryKeyValueStore(), silentLog))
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

describe('HTTP smoke', () => {
  it('answers liveness with the release, uncached, with a request id and security headers', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/health/live' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', release: 'test-release' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(isRequestId(String(response.headers['x-request-id']))).toBe(true);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('answers an unknown route with the error envelope under the same request id', async () => {
    const inbound = '0190a5f4-7b2c-7d3e-8f41-2a6b9c0d1e2f';
    const response = await app.inject({
      method: 'GET',
      url: '/v1/no-such-route',
      headers: { 'x-request-id': inbound },
    });
    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-request-id']).toBe(inbound);
    expect(apiErrorSchema.parse(response.json())).toEqual({
      error: {
        code: 'not_found',
        message: 'The requested resource was not found.',
        status: 404,
        requestId: inbound,
      },
    });
  });

  it('serves a stored bank logo to anyone, cacheable and inert when opened directly', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/sources/adb/logo' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(LOGO);
    expect(response.headers['content-type']).toBe('image/svg+xml');
    expect(response.headers['cache-control']).toBe(
      'public, max-age=86400, stale-while-revalidate=604800',
    );
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    const missing = await app.inject({ method: 'GET', url: '/v1/sources/ebrd/logo' });
    expect(missing.statusCode).toBe(404);
    const unknown = await app.inject({ method: 'GET', url: '/v1/sources/imf/logo' });
    expect(unknown.statusCode).toBe(400);
  });

  it('closes member routes to anonymous callers', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/me' });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: 'not_authenticated' } });
    const screening = await app.inject({
      method: 'POST',
      url: '/v1/organization/partners/screening',
      payload: { names: ['Royal Dizayn Loyiha'] },
    });
    expect(screening.statusCode).toBe(401);
  });

  it('verifies the Clerk webhook over the raw body and acknowledges unmirrored events', async () => {
    const payload = JSON.stringify({ type: 'session.created', object: 'event', data: {} });
    const sentAt = new Date();
    const headers = {
      'content-type': 'application/json',
      'svix-id': 'msg_smoke_1',
      'svix-timestamp': String(Math.floor(sentAt.getTime() / 1000)),
      'svix-signature': new Webhook(TEST_WEBHOOK_SECRET).sign('msg_smoke_1', sentAt, payload),
    };
    const accepted = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers,
      payload,
    });
    expect(accepted.statusCode).toBe(204);

    const forged = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers: { ...headers, 'svix-id': 'msg_smoke_2' },
      payload,
    });
    expect(forged.statusCode).toBe(400);
    expect(forged.json()).toMatchObject({ error: { code: 'webhook_invalid' } });
  });

  it('maps transport failures into the envelope', async () => {
    const malformed = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers: { 'content-type': 'application/json' },
      payload: '{"type":',
    });
    expect(malformed.json()).toMatchObject({ error: { code: 'parse_error', status: 400 } });

    const tooLarge = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ padding: 'x'.repeat(1_100_000) }),
    });
    expect(tooLarge.json()).toMatchObject({ error: { code: 'payload_too_large', status: 413 } });

    const text = await app.inject({
      method: 'POST',
      url: '/v1/webhooks/clerk',
      headers: { 'content-type': 'text/plain' },
      payload: 'hello',
    });
    expect(text.json()).toMatchObject({ error: { code: 'unsupported_media_type', status: 415 } });
  });

  it('answers CORS preflights for configured origins only', async () => {
    const preflight = (origin: string) =>
      app.inject({
        method: 'OPTIONS',
        url: '/v1/me',
        headers: { origin, 'access-control-request-method': 'GET' },
      });
    const allowed = await preflight('http://localhost:3000');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const denied = await preflight('https://evil.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
});
