import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import { silentLog } from '../logging/log-sink.js';
import { streamErrorData, streamSse } from './sse.js';

const eventSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('draft'), data: z.object({ text: z.string() }) }),
  z.object({
    event: z.literal('error'),
    data: z.object({ code: z.string(), message: z.string().nullable() }),
  }),
]);
type Event = z.infer<typeof eventSchema>;

async function* events(items: readonly Event[], failure?: Error): AsyncIterable<Event> {
  for (const item of items) {
    await Promise.resolve();
    yield item;
  }
  if (failure !== undefined) {
    throw failure;
  }
}

async function serve(produce: () => AsyncIterable<Event>) {
  const app = Fastify();
  app.addHook('onRequest', (_request, reply, done) => {
    // Stands in for CORS / request-id hooks, whose headers must survive the hijack.
    void reply.header('access-control-allow-origin', 'http://localhost:3000');
    done();
  });
  app.get('/stream', async (request, reply) => {
    await streamSse(
      request,
      reply,
      {
        schema: eventSchema,
        shutdownSignal: new AbortController().signal,
        logger: silentLog,
        onError: (error): Event => ({ event: 'error', data: streamErrorData(error) }),
      },
      produce,
    );
  });
  const response = await app.inject({ method: 'GET', url: '/stream' });
  await app.close();
  return response;
}

describe('streamSse', () => {
  it('writes validated events with the headers set before the stream started', async () => {
    const response = await serve(() =>
      events([
        { event: 'draft', data: { text: 'The bid security' } },
        { event: 'draft', data: { text: 'The bid security is USD 10,000.' } },
      ]),
    );
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('text/event-stream; charset=utf-8');
    expect(response.headers['cache-control']).toBe('no-store, no-transform');
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(response.body).toBe(
      ': connected\n\n' +
        'event: draft\ndata: {"text":"The bid security"}\n\n' +
        'event: draft\ndata: {"text":"The bid security is USD 10,000."}\n\n',
    );
  });

  it('ends a failed stream with an in-band error event carrying only the code', async () => {
    const response = await serve(() =>
      events(
        [{ event: 'draft', data: { text: 'partial' } }],
        new Error('upstream model 529 at https://internal'),
      ),
    );
    expect(response.body).toContain('event: error\ndata: {"code":"internal_error","message":null}');
    expect(response.body).not.toContain('upstream model');
  });

  it('passes a deliberate refusal through with its code and message', async () => {
    const response = await serve(() =>
      events([], new AppError('quota_exhausted', 429, 'Monthly allowance used.')),
    );
    expect(response.body).toContain(
      'data: {"code":"quota_exhausted","message":"Monthly allowance used."}',
    );
  });
});
