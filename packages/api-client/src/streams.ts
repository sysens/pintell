import {
  API_ROUTES,
  CHAT_STREAM_EVENTS,
  CHAT_TERMINAL_EVENTS,
  chatStreamEventSchema,
  ensureError,
  jsonValueSchema,
  TOR_LETTER_STREAM_EVENTS,
  TOR_LETTER_TERMINAL_EVENTS,
  torLetterStreamEventSchema,
  type ChatStreamEvent,
  type JsonValue,
  type TorLetterStreamEvent,
  type chatStreamBodySchema,
  type torLetterBodySchema,
} from '@pintell/contracts';
import type { z } from 'zod';

import {
  ApiRequestError,
  contractViolation,
  networkFailure,
  type ResponseContext,
} from './errors.js';
import { parseSseStream, type SseFrame } from './sse.js';
import type { CallOptions, RequestSpec, Transport } from './transport.js';
import type { BodyOf } from './types.js';

export interface EventStreamSpec<S extends z.ZodType> {
  /** Discriminated union of `{ event, data }` objects. */
  schema: S;
  /** Event names this client understands; newer ones from the server are skipped. */
  events: readonly string[];
  /** Events after which the server closes the stream. */
  terminal: readonly string[];
}

function decodeEvent<S extends z.ZodType>(
  schema: S,
  frame: SseFrame,
  context: ResponseContext,
): z.output<S> {
  let data: JsonValue;
  try {
    data = jsonValueSchema.parse(JSON.parse(frame.data));
  } catch (error) {
    throw contractViolation(
      `Event "${frame.event}" does not carry JSON`,
      context,
      ensureError(error),
    );
  }
  const result = schema.safeParse({ event: frame.event, data });
  if (!result.success) {
    throw contractViolation(
      `Event "${frame.event}" does not match the API contract`,
      context,
      result.error,
    );
  }
  return result.data;
}

/**
 * Validates SSE frames against an event schema. Ends after the first terminal
 * event (which cancels the underlying stream); a stream that closes before one
 * is a failure, never a silently truncated answer.
 */
export async function* readEventStream<S extends z.ZodType>(
  frames: AsyncIterable<SseFrame>,
  spec: EventStreamSpec<S>,
  context: ResponseContext,
  signal?: AbortSignal,
): AsyncGenerator<z.output<S>, void, undefined> {
  try {
    for await (const frame of frames) {
      if (!spec.events.includes(frame.event)) {
        continue;
      }
      yield decodeEvent(spec.schema, frame, context);
      if (spec.terminal.includes(frame.event)) {
        return;
      }
    }
  } catch (error) {
    const failure = ensureError(error);
    throw failure instanceof ApiRequestError ? failure : networkFailure(failure, signal);
  }
  throw new ApiRequestError({
    code: 'service_unavailable',
    status: context.status,
    message: 'The event stream ended before its final event',
    requestId: context.requestId,
  });
}

async function* openEventStream<S extends z.ZodType>(
  transport: Transport,
  request: RequestSpec,
  spec: EventStreamSpec<S>,
): AsyncGenerator<z.output<S>, void, undefined> {
  const { body, context } = await transport.eventStream(request);
  yield* readEventStream(parseSseStream(body), spec, context, request.signal);
}

/**
 * Asks a question and yields the validated chat events as they arrive:
 * `stage`, `sources`, `draft`, `claim`, then one terminal `answer` or
 * `error`. The request is sent when iteration starts; abort it with
 * `options.signal` or by leaving the loop.
 */
export function streamChat(
  transport: Transport,
  body: BodyOf<typeof chatStreamBodySchema>,
  options?: CallOptions,
): AsyncGenerator<ChatStreamEvent, void, undefined> {
  return openEventStream(
    transport,
    { method: 'POST', path: API_ROUTES.chat.stream, body, signal: options?.signal },
    { schema: chatStreamEventSchema, events: CHAT_STREAM_EVENTS, terminal: CHAT_TERMINAL_EVENTS },
  );
}

/**
 * Drafts a Terms-of-Reference request letter for a tender: `draft` deltas to
 * append, then one terminal `letter` or `error`.
 */
export function streamTorLetter(
  transport: Transport,
  tenderId: string,
  body: BodyOf<typeof torLetterBodySchema>,
  options?: CallOptions,
): AsyncGenerator<TorLetterStreamEvent, void, undefined> {
  return openEventStream(
    transport,
    {
      method: 'POST',
      path: API_ROUTES.tenders.torRequestLetter(tenderId),
      body,
      signal: options?.signal,
    },
    {
      schema: torLetterStreamEventSchema,
      events: TOR_LETTER_STREAM_EVENTS,
      terminal: TOR_LETTER_TERMINAL_EVENTS,
    },
  );
}
