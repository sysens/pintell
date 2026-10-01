import { Injectable } from '@nestjs/common';
import {
  type ClaudeClient,
  streamTorRequestLetter,
  type TorLetterInput,
  type TorLetterResult,
} from '@pintell/ai';
import type { TorLetterBody, TorLetterStreamEvent } from '@pintell/contracts';
import { InjectPinoLogger } from 'nestjs-pino';

import type { Principal } from '../../common/auth/principal.js';
import { AppError, notFound } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { TokenQuotaService } from '../../infrastructure/quota/token-quota.service.js';
import { failureCode } from '../models/model-failure.js';
import { streamWhile } from '../models/event-channel.js';
import { ModelRuntime } from '../models/model-runtime.js';
import { abortedUsage, QuotaHold, usageOf } from '../models/quota-hold.js';
import {
  letterInput,
  letterPromptTokens,
  letterRecipient,
  letterSubject,
} from './tor-letter-input.js';
import { TorLetterRepository } from './tor-letter.repository.js';

export interface PreparedLetter {
  readonly input: TorLetterInput;
  readonly client: ClaudeClient;
  readonly hold: QuotaHold;
  readonly promptTokens: number;
}

/**
 * `POST /v1/tenders/:id/tor-request-letter` (L-63, pitch "ToR Missing"): a
 * formal request for the Terms of Reference, drafted from the notice's own
 * facts and streamed for the vendor to review and send themselves. Nothing
 * is sent from here.
 */
@Injectable()
export class TorLetterService {
  constructor(
    private readonly repository: TorLetterRepository,
    private readonly runtime: ModelRuntime,
    private readonly quota: TokenQuotaService,
    @InjectPinoLogger(TorLetterService.name) private readonly logger: LogSink,
  ) {}

  /** Refusals before the stream opens: unknown notice, no model, no allowance. */
  async prepare(
    principal: Principal,
    organizationId: string,
    noticeId: string,
    body: TorLetterBody,
  ): Promise<PreparedLetter> {
    const client = this.runtime.requireClaude();
    const [notice, organizationName] = await Promise.all([
      this.repository.notice(noticeId),
      this.repository.organizationName(organizationId),
    ]);
    if (notice === null) {
      throw notFound();
    }
    if (organizationName === null) {
      throw new AppError('organization_required', 403);
    }
    const input = letterInput(notice, organizationName, body, new Date());
    const promptTokens = letterPromptTokens(input);
    const reservation = await this.quota.reserve(
      organizationId,
      promptTokens + this.runtime.config.torLetter.maxTokens,
    );
    this.logger.debug({ userId: principal.userId, noticeId }, 'drafting a ToR request letter');
    return {
      input,
      client,
      hold: new QuotaHold(this.quota, reservation, this.logger),
      promptTokens,
    };
  }

  async *stream(
    letter: PreparedLetter,
    signal: AbortSignal,
  ): AsyncGenerator<TorLetterStreamEvent, void, undefined> {
    let streamedChars = 0;
    try {
      const stream = streamWhile<string, TorLetterResult>((emit) =>
        streamTorRequestLetter(letter.client, letter.input, {
          settings: this.runtime.config.torLetter,
          onText: emit,
          signal,
        }),
      );
      let next = await stream.next();
      while (next.done !== true) {
        streamedChars += next.value.length;
        yield { event: 'draft', data: { delta: next.value } };
        next = await stream.next();
      }
      const result = next.value;
      if (!result.ok) {
        if (result.reason === 'aborted' || signal.aborted) {
          return;
        }
        if (result.meta === null) {
          await letter.hold.release();
        } else {
          await letter.hold.settle(usageOf(result.meta));
        }
        this.logger.warn({ reason: result.reason, detail: result.message }, 'ToR letter failed');
        yield { event: 'error', data: { code: failureCode(result.reason), message: null } };
        return;
      }
      await letter.hold.settle(usageOf(result.meta));
      yield {
        event: 'letter',
        data: {
          locale: letter.input.locale,
          subject: letterSubject(letter.input),
          body: result.value.text,
          recipient: letterRecipient(letter.input),
        },
      };
    } finally {
      // A reader who left mid-letter pays for the prompt and the text already produced.
      await letter.hold.settle(abortedUsage(letter.promptTokens, streamedChars));
    }
  }
}
