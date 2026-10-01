import { once } from 'node:events';

import { ensureError, type StreamError } from '@pintell/contracts';
import { captureException } from '@sentry/nestjs';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import type { LogSink } from '../logging/log-sink.js';

/** One server-sent event as the contracts describe them (`{ event, data }`). */
export interface SseEvent {
  readonly event: string;
  readonly data: object;
}

export interface SseOptions<Event extends SseEvent> {
  /** The contracts union (`chatStreamEventSchema`); every event is validated before it is written. */
  readonly schema: z.ZodType<Event>;
  /** `LifecycleService.shutdownSignal`: ends the stream when the process is stopping. */
  readonly shutdownSignal: AbortSignal;
  readonly logger: LogSink;
  /** The in-band terminal event for a failure after the 200 was sent (see `streamErrorData`). */
  readonly onError?: (error: Error) => Event | null;
  /** Comment line interval; proxies drop connections silent for ~60 s. Default 15 s. */
  readonly heartbeatMs?: number;
}

const DEFAULT_HEARTBEAT_MS = 15_000;

/** The `data` of a contracts `error` event: the code a client translates, never internals. */
export function streamErrorData(error: Error): StreamError {
  return error instanceof AppError
    ? { code: error.code, message: error.message }
    : { code: 'internal_error', message: null };
}

export function formatSseEvent(event: SseEvent): string {
  return `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

/**
 * Streams `produce(signal)` as `text/event-stream` on a Fastify reply.
 *
 * Checks that can refuse the request (authorization, quota) belong before this
 * call, while an error can still become a normal JSON response. From here on the
 * status is 200 and failures travel in-band. `signal` aborts when the client
 * disconnects or the server shuts down; the producer must stop its upstream work
 * (model call) on it. Heartbeat comments keep proxies from closing an idle stream.
 */
export async function streamSse<Event extends SseEvent>(
  request: FastifyRequest,
  reply: FastifyReply,
  options: SseOptions<Event>,
  produce: (signal: AbortSignal) => AsyncIterable<Event>,
): Promise<void> {
  const controller = new AbortController();
  const response = reply.raw;
  const onClose = (): void => {
    controller.abort(new Error('client disconnected'));
  };
  const onShutdown = (): void => {
    controller.abort(new Error('server shutting down'));
  };
  response.once('close', onClose);
  options.shutdownSignal.addEventListener('abort', onShutdown, { once: true });

  // Headers already set by hooks (CORS, security headers, request id) live on the
  // Fastify reply; a hijacked response has to carry them over itself.
  reply.hijack();
  const inherited = Object.fromEntries(
    Object.entries(reply.getHeaders()).filter(([, value]) => value !== undefined),
  );
  response.writeHead(200, {
    ...inherited,
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store, no-transform',
    connection: 'keep-alive',
    // Tells nginx-style proxies not to buffer the stream.
    'x-accel-buffering': 'no',
  });

  const write = async (chunk: string): Promise<void> => {
    if (controller.signal.aborted || response.writableEnded) {
      return;
    }
    if (!response.write(chunk)) {
      await once(response, 'drain', { signal: controller.signal });
    }
  };
  const heartbeat = setInterval(() => {
    // Rejects only once the stream is aborted, which the loop below already handles.
    void write(': keep-alive\n\n').catch(() => undefined);
  }, options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS);

  try {
    await write(': connected\n\n');
    for await (const event of produce(controller.signal)) {
      if (controller.signal.aborted) {
        break;
      }
      await write(formatSseEvent(options.schema.parse(event)));
    }
  } catch (caught) {
    const error = ensureError(caught);
    if (!controller.signal.aborted) {
      options.logger.error({ err: error, requestId: request.id }, 'event stream failed');
      if (!(error instanceof AppError)) {
        captureException(error, { tags: { requestId: request.id } });
      }
      const terminal = options.onError?.(error) ?? null;
      if (terminal !== null) {
        // Best effort: if the client is already gone there is nobody left to tell.
        await write(formatSseEvent(options.schema.parse(terminal))).catch(() => undefined);
      }
    }
  } finally {
    clearInterval(heartbeat);
    response.off('close', onClose);
    options.shutdownSignal.removeEventListener('abort', onShutdown);
    if (!response.writableEnded) {
      response.end();
    }
  }
}
