import { EventEmitter } from 'node:events';

import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';

import { watchResponse } from '../common/http/response-watch.js';
import { applyRouteTimeouts, MODEL_ROUTE_MARGIN_MS } from './configure-app.js';

/** A raw response as a bare emitter, so `close` can be fired by hand. */
function fakeResponse(writableEnded: boolean): EventEmitter & { writableEnded: boolean } {
  return Object.assign(new EventEmitter(), { writableEnded });
}

describe('watchResponse', () => {
  it('aborts when the client goes away and when a reply was sent before the handler finished', () => {
    const gone = fakeResponse(false);
    const disconnect = watchResponse(gone);
    gone.emit('close');
    expect(disconnect.signal.reason).toEqual(new Error('client disconnected'));

    const answered = fakeResponse(true);
    const timedOut = watchResponse(answered);
    answered.emit('close');
    expect(timedOut.signal.reason).toEqual(new Error('response sent before the handler finished'));
  });

  it('stops watching once released, so the handler’s own answer aborts nothing', () => {
    const raw = fakeResponse(true);
    const watch = watchResponse(raw);
    watch.release();
    raw.emit('close');
    expect(watch.signal.aborted).toBe(false);
    expect(raw.listenerCount('close')).toBe(0);
  });
});

describe('route timeouts', () => {
  const app = Fastify({ handlerTimeout: 40 });

  afterEach(async () => {
    await app.close();
  });

  it('gives a model-waiting route the model timeout plus a margin, and stops work Fastify answered for', async () => {
    applyRouteTimeouts(app, 120_000);
    const signals: AbortSignal[] = [];
    app.get('/model', { config: { waitsForModel: true } }, (request) =>
      Promise.resolve({ timeout: request.routeOptions.handlerTimeout }),
    );
    app.get('/plain', async (_request, reply) => {
      const watch = watchResponse(reply.raw);
      signals.push(watch.signal);
      await new Promise<void>((resolve) => {
        watch.signal.addEventListener('abort', () => {
          resolve();
        });
      });
      watch.release();
      return { late: true };
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;

    const model = await fetch(`http://127.0.0.1:${port}/model`);
    expect(await model.json()).toEqual({ timeout: 120_000 + MODEL_ROUTE_MARGIN_MS });

    // The 40 ms default answers 503 first; the handler's paid work is told to stop.
    const plain = await fetch(`http://127.0.0.1:${port}/plain`);
    expect(plain.status).toBe(503);
    await expect.poll(() => signals[0]?.aborted).toBe(true);
  });
});
