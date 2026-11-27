import { Injectable } from '@nestjs/common';
import type { ContactRequestBody } from '@pintell/contracts';

import { JobsService } from '../../infrastructure/queue/jobs.service.js';

/** The one collaborator, as the narrow shape this service uses (tests pass a plain object). */
export type ContactJobProducer = Pick<JobsService, 'enqueue'>;

/**
 * Takes a message from the public contact form and queues its delivery to the
 * team's Telegram chat. The queue is the delivery guarantee: a Telegram outage
 * is retried by the worker, and Redis being down fails the request (503), so
 * the visitor is never told "sent" about a message nobody will get.
 */
@Injectable()
export class ContactService {
  constructor(private readonly jobs: JobsService) {}

  /** True when the message was queued; false for an automated submission, which is dropped. */
  async receive(body: ContactRequestBody, requestId: string, now = new Date()): Promise<boolean> {
    return receiveContactRequest(this.jobs, body, requestId, now);
  }
}

/**
 * The honeypot decides: the form hides `website` from people, so a filled one
 * is a bot. It gets the same answer as a person and no job, which gives it
 * nothing to adapt to.
 */
export async function receiveContactRequest(
  jobs: ContactJobProducer,
  body: ContactRequestBody,
  requestId: string,
  now: Date,
): Promise<boolean> {
  if ((body.website ?? '').trim() !== '') {
    return false;
  }
  await jobs.enqueue(
    'notify',
    'contact-request',
    {
      name: body.name,
      email: body.email,
      message: body.message,
      locale: body.locale,
      receivedAt: now.toISOString(),
    },
    { requestId },
  );
  return true;
}
