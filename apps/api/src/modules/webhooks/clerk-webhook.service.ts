import type { IncomingHttpHeaders } from 'node:http';

import { Inject, Injectable } from '@nestjs/common';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import { AccountSyncService } from '../accounts/account-sync.service.js';
import { type AccountSync, routeClerkEvent } from './clerk-event-router.js';
import { ClerkWebhookVerifier } from './clerk-webhook.verifier.js';
import { WebhookIdempotency } from './webhook-idempotency.js';

export const CLERK_WEBHOOK_VERIFIER = Symbol('CLERK_WEBHOOK_VERIFIER');
export const WEBHOOK_IDEMPOTENCY = Symbol('WEBHOOK_IDEMPOTENCY');

/** Verify → claim the message id → reconcile → remember it as done. */
@Injectable()
export class ClerkWebhookService {
  constructor(
    @Inject(CLERK_WEBHOOK_VERIFIER) private readonly verifier: ClerkWebhookVerifier,
    @Inject(WEBHOOK_IDEMPOTENCY) private readonly idempotency: WebhookIdempotency,
    @Inject(AccountSyncService) private readonly sync: AccountSync,
    @InjectPinoLogger(ClerkWebhookService.name) private readonly logger: LogSink,
  ) {}

  async handle(rawBody: Buffer | undefined, headers: IncomingHttpHeaders): Promise<void> {
    const { id, event } = this.verifier.verify(rawBody, headers);
    const claim = await this.idempotency.claim(id);
    if (claim === 'duplicate') {
      this.logger.debug({ messageId: id, type: event.type }, 'webhook already processed');
      return;
    }
    if (claim === 'in-progress') {
      // Another replica is handling this delivery; Svix will ask again.
      throw new AppError('conflict', 409, 'This event is already being processed.', {
        retryAfterSeconds: 5,
      });
    }
    try {
      const outcome = await routeClerkEvent(event, this.sync);
      this.logger.info({ messageId: id, type: event.type, outcome }, 'clerk webhook');
    } catch (error) {
      if (claim === 'claimed') {
        await this.idempotency.abandon(id);
      }
      throw error;
    }
    await this.idempotency.complete(id);
  }
}
