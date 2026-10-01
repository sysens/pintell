import type { IncomingHttpHeaders } from 'node:http';

import { type ClerkWebhookEvent, clerkWebhookEventSchema, ensureError } from '@pintell/contracts';
import { Webhook } from 'svix';
import { z } from 'zod';

import { AppError } from '../../common/errors/app-error.js';

const svixIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

export interface VerifiedWebhook {
  /** Svix message id: stable across redeliveries of the same event. */
  readonly id: string;
  readonly event: ClerkWebhookEvent;
}

function header(headers: IncomingHttpHeaders, name: string): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function invalid(cause?: Error): AppError {
  return new AppError('webhook_invalid', 400, undefined, cause === undefined ? {} : { cause });
}

/**
 * Checks a Clerk webhook's Svix signature over the exact bytes received (a parsed
 * and re-serialised body would not match) and its timestamp (Svix rejects
 * deliveries older than five minutes, so a captured request cannot be replayed
 * later), then parses the envelope. Every failure is 400 `webhook_invalid`.
 */
export class ClerkWebhookVerifier {
  private readonly webhook: Webhook;

  constructor(signingSecret: string) {
    this.webhook = new Webhook(signingSecret);
  }

  verify(rawBody: Buffer | undefined, headers: IncomingHttpHeaders): VerifiedWebhook {
    const id = svixIdSchema.safeParse(header(headers, 'svix-id'));
    const timestamp = header(headers, 'svix-timestamp');
    const signature = header(headers, 'svix-signature');
    if (
      !id.success ||
      rawBody === undefined ||
      timestamp === undefined ||
      signature === undefined
    ) {
      throw invalid();
    }
    try {
      this.webhook.verify(rawBody, {
        'svix-id': id.data,
        'svix-timestamp': timestamp,
        'svix-signature': signature,
      });
    } catch (error) {
      throw invalid(ensureError(error));
    }
    let payload: object;
    try {
      payload = z.looseObject({}).parse(JSON.parse(rawBody.toString('utf8')));
    } catch (error) {
      throw invalid(ensureError(error));
    }
    const event = clerkWebhookEventSchema.safeParse(payload);
    if (!event.success) {
      throw invalid(event.error);
    }
    return { id: id.data, event: event.data };
  }
}
