import type { ClaudeClient, ClaudeMessage, ClaudeRequest, ClaudeSendOptions } from '@pintell/ai';

import type { LogSink } from '../../../common/logging/log-sink.js';
import type { QuotaStore } from '../../../infrastructure/quota/quota-store.js';
import {
  type TokenReservation,
  TokenQuotaService,
  type TokenUsageReport,
} from '../../../infrastructure/quota/token-quota.service.js';

/**
 * A local copy of the ai package's scripted client (its fixtures are not
 * exported): records requests, streams each text block in small chunks, and
 * fails when asked for more answers than scripted.
 */
export function message(
  text: string,
  options: { input?: number; output?: number; stopReason?: ClaudeMessage['stop_reason'] } = {},
): ClaudeMessage {
  return {
    content: [{ type: 'text', text, citations: null }],
    model: 'claude-opus-5',
    stop_reason: options.stopReason ?? 'end_turn',
    stop_details: null,
    usage: {
      cache_creation: null,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      fallback_credit: null,
      inference_geo: null,
      input_tokens: options.input ?? 1000,
      iterations: null,
      output_tokens: options.output ?? 200,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: 'standard',
      speed: null,
    },
  };
}

type ScriptEntry = ClaudeMessage | Error | ((options: ClaudeSendOptions) => Promise<ClaudeMessage>);

export class ScriptedClaude implements ClaudeClient {
  readonly requests: ClaudeRequest[] = [];
  private readonly script: ScriptEntry[];

  constructor(
    script: ScriptEntry[],
    private readonly chunkSize = 9,
  ) {
    this.script = [...script];
  }

  send(request: ClaudeRequest, options: ClaudeSendOptions = {}): Promise<ClaudeMessage> {
    this.requests.push(request);
    const next = this.script.shift();
    if (next === undefined) {
      return Promise.reject(new Error('More requests than scripted'));
    }
    if (next instanceof Error) {
      return Promise.reject(next);
    }
    if (typeof next === 'function') {
      return next(options);
    }
    for (const block of next.content) {
      if (block.type === 'text' && options.onText !== undefined) {
        for (let at = 0; at < block.text.length; at += this.chunkSize) {
          options.onText(block.text.slice(at, at + this.chunkSize));
        }
      }
    }
    return Promise.resolve(next);
  }
}

/** Every store call fails: the ledger below overrides all the methods that would reach it. */
const UNUSED_STORE: QuotaStore = {
  organizationQuota: () => Promise.reject(new Error('not used')),
  policy: () => Promise.reject(new Error('not used')),
  usage: () => Promise.reject(new Error('not used')),
  reserve: () => Promise.reject(new Error('not used')),
  settle: () => Promise.reject(new Error('not used')),
  release: () => Promise.reject(new Error('not used')),
};

/** The quota service as a ledger of reservations, settlements and releases. */
export class QuotaLedger extends TokenQuotaService {
  readonly settled: TokenUsageReport[] = [];
  released = 0;
  readonly reserved: number[] = [];
  refuse: Error | null = null;

  constructor() {
    super(UNUSED_STORE);
  }

  override reserve(organizationId: string, tokens: number): Promise<TokenReservation> {
    if (this.refuse !== null) {
      return Promise.reject(this.refuse);
    }
    this.reserved.push(tokens);
    return Promise.resolve({ organizationId, period: '2026-09', reserved: tokens });
  }

  override settle(_reservation: TokenReservation, usage: TokenUsageReport): Promise<void> {
    this.settled.push(usage);
    return Promise.resolve();
  }

  override release(): Promise<void> {
    this.released += 1;
    return Promise.resolve();
  }
}

/** A log that keeps what it was told, for assertions on logged failures. */
export class RecordingLog implements LogSink {
  readonly lines: { level: string; message: string; details: object }[] = [];

  error(details: object, message: string): void {
    this.lines.push({ level: 'error', message, details });
  }

  warn(details: object, message: string): void {
    this.lines.push({ level: 'warn', message, details });
  }

  info(details: object, message: string): void {
    this.lines.push({ level: 'info', message, details });
  }

  debug(details: object, message: string): void {
    this.lines.push({ level: 'debug', message, details });
  }
}
