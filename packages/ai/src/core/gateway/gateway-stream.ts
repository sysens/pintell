import type Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';

import type { ClaudeMessage } from '../claude-client.js';

/** One `chat.completion.chunk`, or the error frame a gateway sends when its provider fails mid-stream. */
const chunkSchema = z.object({
  model: z.string().nullish(),
  error: z
    .object({
      message: z.string().nullish(),
      type: z.string().nullish(),
      code: z.union([z.string(), z.number()]).nullish(),
    })
    .nullish(),
  choices: z
    .array(
      z.object({
        delta: z
          .object({
            content: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  index: z.number().int().nonnegative(),
                  id: z.string().nullish(),
                  function: z
                    .object({ name: z.string().nullish(), arguments: z.string().nullish() })
                    .nullish(),
                }),
              )
              .nullish(),
          })
          .nullish(),
        finish_reason: z.string().nullish(),
      }),
    )
    .nullish(),
  usage: z
    .object({ prompt_tokens: z.number().int(), completion_tokens: z.number().int() })
    .nullish(),
});
export type GatewayChunk = z.infer<typeof chunkSchema>;

/** A gateway's error frame: its provider failed after the stream had opened. */
export class GatewayStreamError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GatewayStreamError';
  }
}

/** The `data:` payloads of a server-sent event stream, `[DONE]` and `: ping` comments left out. */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  // Decoded a chunk at a time: `stream: true` keeps a character that two chunks split
  // whole, and the last call, without a chunk, gives back whatever was still held.
  const decoder = new TextDecoder();
  let buffer = '';
  let data: string[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/u);
    buffer = done ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (line === '') {
        const payload = data.join('\n');
        data = [];
        if (payload !== '' && payload !== '[DONE]') {
          yield payload;
        }
      } else if (line.startsWith('data:')) {
        data.push(line.slice(5).trimStart());
      }
    }
    if (done) {
      const payload = data.join('\n');
      if (payload !== '' && payload !== '[DONE]') {
        yield payload;
      }
      return;
    }
  }
}

export function parseChunk(payload: string): GatewayChunk {
  return chunkSchema.parse(JSON.parse(payload));
}

const STOP_REASONS: Readonly<Record<string, Anthropic.Beta.BetaStopReason>> = {
  stop: 'end_turn',
  length: 'max_tokens',
  tool_calls: 'tool_use',
  function_call: 'tool_use',
  content_filter: 'refusal',
};

const jsonValue = z.json();

/** Tool arguments as JSON; a malformed string stays a string for the caller's schema to refuse. */
function toolInput(argumentsText: string): z.infer<typeof jsonValue> {
  try {
    return jsonValue.parse(JSON.parse(argumentsText === '' ? '{}' : argumentsText));
  } catch {
    return argumentsText;
  }
}

/**
 * Rebuilds one answer from its chunks, in the shape the Messages API returns,
 * so everything downstream (text, tool calls, stop reason, usage and cost) is
 * read exactly as it is from Claude directly. Visible text is handed to
 * `onText` as it arrives; reasoning is not part of the answer and is dropped.
 */
export class GatewayAnswer {
  #text = '';
  #model: string | null = null;
  #finish: string | null = null;
  #usage = { input: 0, output: 0 };
  readonly #calls = new Map<number, { id: string; name: string; args: string }>();

  constructor(private readonly onText?: (delta: string) => void) {}

  add(chunk: GatewayChunk): void {
    if (chunk.error !== null && chunk.error !== undefined) {
      const code = typeof chunk.error.code === 'number' ? chunk.error.code : 502;
      throw new GatewayStreamError(code, chunk.error.message ?? 'The model provider failed.');
    }
    this.#model = chunk.model ?? this.#model;
    if (chunk.usage !== null && chunk.usage !== undefined) {
      this.#usage = { input: chunk.usage.prompt_tokens, output: chunk.usage.completion_tokens };
    }
    for (const choice of chunk.choices ?? []) {
      this.#finish = choice.finish_reason ?? this.#finish;
      const content = choice.delta?.content ?? '';
      if (content !== '') {
        this.#text += content;
        this.onText?.(content);
      }
      for (const call of choice.delta?.tool_calls ?? []) {
        const held = this.#calls.get(call.index) ?? { id: '', name: '', args: '' };
        this.#calls.set(call.index, {
          id: call.id ?? held.id,
          name: call.function?.name ?? held.name,
          args: held.args + (call.function?.arguments ?? ''),
        });
      }
    }
  }

  /** The finished answer; `model` names the gateway too, so the cost table can tell them apart. */
  message(requestedModel: string, gateway: string): ClaudeMessage {
    const content: Anthropic.Beta.BetaContentBlock[] = [];
    if (this.#text !== '') {
      content.push({ type: 'text', text: this.#text, citations: null });
    }
    for (const [index, call] of [...this.#calls].sort(([left], [right]) => left - right)) {
      content.push({
        type: 'tool_use',
        id: call.id === '' ? `call_${String(index)}` : call.id,
        name: call.name,
        input: toolInput(call.args),
      });
    }
    return {
      content,
      model: `${gateway}/${this.#model ?? requestedModel}`,
      stop_reason: this.#finish === null ? null : (STOP_REASONS[this.#finish] ?? 'end_turn'),
      stop_details: null,
      usage: {
        input_tokens: this.#usage.input,
        output_tokens: this.#usage.output,
        cache_creation: null,
        cache_creation_input_tokens: null,
        cache_read_input_tokens: null,
        fallback_credit: null,
        inference_geo: null,
        iterations: null,
        output_tokens_details: null,
        server_tool_use: null,
        service_tier: null,
        speed: null,
      },
    };
  }
}
