import { callClaude, type CallMeta } from '../core/claude-call.js';
import type { ClaudeClient } from '../core/claude-client.js';
import type { AiFailure } from '../core/failure.js';
import { parseJsonAnswer } from '../core/structured-output.js';
import { type ChatClaim, checkClaim, rawAnswerSchema, validateAnswer } from './answer.js';
import type { BuiltChatRequest } from './build-request.js';
import { ClaimStreamScanner } from './claim-scanner.js';
import { CHAT_PROMPT_VERSION } from './system-prompt.js';

/**
 * What the SSE endpoint forwards while the model writes. Indices are positions
 * in the model's own claim list: a draft at index i is replaced by the claim at
 * index i, or withdrawn by `unsupported` when nothing it cited exists.
 */
export type ChatStreamEvent =
  | { type: 'draft'; index: number; text: string }
  | { type: 'claim'; index: number; claim: ChatClaim }
  | { type: 'unsupported'; index: number };

export interface ChatAnswer {
  claims: ChatClaim[];
  unsupported: number;
}

export type ChatAnswerResult =
  | { ok: true; value: ChatAnswer; meta: CallMeta }
  | ({ ok: false; meta: CallMeta | null } & AiFailure);

export interface StreamAnswerOptions {
  onEvent?: (event: ChatStreamEvent) => void;
  signal?: AbortSignal;
  now?: () => number;
}

/**
 * Streams one answer. Each claim is announced the moment its object closes,
 * having passed the same citation check the final answer passes, so nothing
 * shown early is later withdrawn; the final answer is then validated whole.
 * Failures (refusal, truncation, transport) come back as data, and the caller
 * still has the sources to show — the honest degradation.
 */
export async function streamChatAnswer(
  client: ClaudeClient,
  built: BuiltChatRequest,
  options: StreamAnswerOptions = {},
): Promise<ChatAnswerResult> {
  const sourceCount = built.sources.length;
  const scanner = new ClaimStreamScanner();
  const { onEvent } = options;
  const onText =
    onEvent === undefined
      ? undefined
      : (delta: string) => {
          for (const event of scanner.push(delta)) {
            if (event.type === 'draft') {
              onEvent(event);
              continue;
            }
            const checked = event.type === 'claim' ? checkClaim(event.claim, sourceCount) : null;
            if (checked?.kind === 'kept') {
              onEvent({ type: 'claim', index: event.index, claim: checked.claim });
            } else {
              onEvent({ type: 'unsupported', index: event.index });
            }
          }
        };
  const call = await callClaude(client, built.request, {
    promptVersion: CHAT_PROMPT_VERSION,
    feature: 'chat',
    ...(onText === undefined ? {} : { onText }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
    ...(options.now === undefined ? {} : { now: options.now }),
  });
  if (!call.ok) {
    return call;
  }
  const parsed = parseJsonAnswer(call.text, rawAnswerSchema);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason, message: parsed.message, meta: call.meta };
  }
  return { ok: true, value: validateAnswer(parsed.value.claims, sourceCount), meta: call.meta };
}
