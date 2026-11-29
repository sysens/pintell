import type Anthropic from '@anthropic-ai/sdk';

import type { ClaudeRequest } from '../claude-client.js';

/** A tool the gateway's model may call: OpenAI's function shape over Anthropic's schema. */
export interface GatewayTool {
  readonly type: 'function';
  readonly function: {
    readonly name: string;
    readonly description?: string;
    readonly parameters: Anthropic.Beta.BetaTool.InputSchema;
  };
}

export interface GatewayToolCall {
  readonly id: string;
  readonly type: 'function';
  readonly function: { readonly name: string; readonly arguments: string };
}

export type GatewayMessage =
  | { readonly role: 'system' | 'user'; readonly content: string }
  | {
      readonly role: 'assistant';
      readonly content: string | null;
      readonly tool_calls?: readonly GatewayToolCall[];
    }
  | { readonly role: 'tool'; readonly tool_call_id: string; readonly content: string };

export type GatewayToolChoice =
  | 'auto'
  | 'none'
  | 'required'
  | { readonly type: 'function'; readonly function: { readonly name: string } };

/** One `POST /chat/completions` body, always streamed (see gateway-client.ts). */
export interface GatewayRequest {
  readonly model: string;
  readonly messages: readonly GatewayMessage[];
  readonly max_tokens: number;
  readonly stream: true;
  readonly response_format?: { readonly type: 'json_object' };
  readonly tools?: readonly GatewayTool[];
  readonly tool_choice?: GatewayToolChoice;
  readonly stop?: readonly string[];
}

/** A request this package builds that an OpenAI-compatible gateway cannot carry. */
export class UnsupportedGatewayRequestError extends Error {
  constructor(message: string) {
    super(`Not available through the model gateway: ${message}`);
    this.name = 'UnsupportedGatewayRequestError';
  }
}

/**
 * The gateway raises a smaller budget anyway: reasoning tokens count toward
 * `max_tokens`, and a short budget spent on thinking returns no answer.
 */
export const GATEWAY_MIN_MAX_TOKENS = 2048;

/**
 * The structured-output schema the Messages API enforces becomes an
 * instruction: an OpenAI-compatible gateway offers JSON mode only, so the
 * shape is stated in the system prompt and `parseJsonAnswer` validates it, as
 * it does every answer.
 */
function schemaInstruction(format: Anthropic.Beta.BetaJSONOutputFormat): string {
  return [
    'Reply with one JSON object and nothing else: no prose, no code fence.',
    'It must conform to this JSON Schema:',
    JSON.stringify(format.schema),
  ].join('\n');
}

function systemText(system: ClaudeRequest['system']): string {
  if (system === undefined) {
    return '';
  }
  return typeof system === 'string' ? system : system.map((block) => block.text).join('\n\n');
}

function toolResultText(content: Anthropic.Beta.BetaToolResultBlockParam['content']): string {
  if (content === undefined) {
    return '';
  }
  if (typeof content === 'string') {
    return content;
  }
  return content.map((part) => (part.type === 'text' ? part.text : '')).join('');
}

/** One Anthropic turn as the OpenAI messages that carry the same content. */
function turnMessages(turn: Anthropic.Beta.BetaMessageParam): GatewayMessage[] {
  if (turn.content === undefined) {
    // A system turn without text only changes effort for later turns, and the
    // gateway decides how its models reason: nothing to carry.
    return [];
  }
  if (typeof turn.content === 'string') {
    return [{ role: turn.role, content: turn.content }];
  }
  let text = '';
  const calls: GatewayToolCall[] = [];
  const results: GatewayMessage[] = [];
  for (const block of turn.content) {
    if (block.type === 'text') {
      text += block.text;
    } else if (block.type === 'tool_use') {
      calls.push({
        id: block.id,
        type: 'function',
        function: { name: block.name, arguments: JSON.stringify(block.input ?? {}) },
      });
    } else if (block.type === 'tool_result') {
      results.push({
        role: 'tool',
        tool_call_id: block.tool_use_id,
        content: toolResultText(block.content),
      });
    } else if (block.type !== 'thinking' && block.type !== 'redacted_thinking') {
      // Earlier reasoning is not replayed; anything else has no OpenAI counterpart.
      throw new UnsupportedGatewayRequestError(`a ${block.type} content block`);
    }
  }
  if (turn.role === 'assistant') {
    return [
      calls.length > 0
        ? { role: 'assistant', content: text === '' ? null : text, tool_calls: calls }
        : { role: 'assistant', content: text },
    ];
  }
  return text === '' ? results : [...results, { role: turn.role, content: text }];
}

function gatewayTools(tools: ClaudeRequest['tools']): GatewayTool[] | undefined {
  if (tools === undefined || tools.length === 0) {
    return undefined;
  }
  return tools.map((tool) => {
    if (!('input_schema' in tool)) {
      // Server tools (web search, code execution) run inside Anthropic's API.
      throw new UnsupportedGatewayRequestError(
        `the server tool ${'name' in tool ? tool.name : tool.type}`,
      );
    }
    return {
      type: 'function',
      function: {
        name: tool.name,
        ...(tool.description === undefined ? {} : { description: tool.description }),
        parameters: tool.input_schema,
      },
    };
  });
}

function gatewayToolChoice(choice: ClaudeRequest['tool_choice']): GatewayToolChoice | undefined {
  switch (choice?.type) {
    case undefined:
      return undefined;
    case 'auto':
      return 'auto';
    case 'any':
      return 'required';
    case 'none':
      return 'none';
    case 'tool':
      return { type: 'function', function: { name: choice.name } };
  }
}

/**
 * A Messages API request as an OpenAI chat completion. What has no
 * counterpart is dropped, never guessed: prompt-cache breakpoints, adaptive
 * thinking and effort (the gateway decides how its models reason), and the
 * refusal fallback. Server tools and non-text content are refused outright.
 */
export function toGatewayRequest(request: ClaudeRequest): GatewayRequest {
  const format = request.output_config?.format ?? null;
  const system = [systemText(request.system), format === null ? '' : schemaInstruction(format)]
    .filter((part) => part !== '')
    .join('\n\n');
  const messages: GatewayMessage[] = [
    ...(system === '' ? [] : [{ role: 'system' as const, content: system }]),
    ...request.messages.flatMap(turnMessages),
  ];
  const tools = gatewayTools(request.tools);
  const toolChoice = gatewayToolChoice(request.tool_choice);
  return {
    model: request.model,
    messages,
    max_tokens: Math.max(request.max_tokens, GATEWAY_MIN_MAX_TOKENS),
    stream: true,
    ...(format === null ? {} : { response_format: { type: 'json_object' } }),
    ...(tools === undefined ? {} : { tools }),
    ...(toolChoice === undefined ? {} : { tool_choice: toolChoice }),
    ...(request.stop_sequences === undefined ? {} : { stop: request.stop_sequences }),
  };
}
