import type { JobPayload } from '@pintell/jobs';
import { formatContactRequestMessage, TelegramNotifier } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';

import { CONTACT_TELEGRAM } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';

/**
 * Delivers a message from the public contact form to the team's Telegram chat,
 * as plain text: a stranger typed it, so none of it is read as markup.
 *
 * The job is the only copy of the message. A Telegram outage throws and is
 * retried; so does a worker with no bot configured, instead of reporting a
 * success nobody received: the job waits (and then stays among the failed
 * ones) until somebody sets the variables. What the visitor wrote is never
 * logged.
 */
@Injectable()
export class ContactRequestHandler {
  constructor(@Inject(CONTACT_TELEGRAM) private readonly telegram: TelegramNotifier) {}

  async handle(payload: JobPayload<'contact-request'>, context: JobContext): Promise<JobResult> {
    if (!this.telegram.configured) {
      throw new Error(
        'No Telegram bot is configured for contact requests: set CONTACT_TELEGRAM_BOT_TOKEN and CONTACT_TELEGRAM_CHAT_ID.',
      );
    }
    await this.telegram.sendText(
      formatContactRequestMessage({
        name: payload.name,
        email: payload.email,
        message: payload.message,
        locale: payload.locale,
        receivedAt: new Date(payload.receivedAt),
      }),
    );
    context.log.info({ locale: payload.locale }, 'Contact request delivered');
    return { sent: true };
  }
}
