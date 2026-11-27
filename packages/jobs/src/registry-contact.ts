import { digestIds } from './digest-ids.js';
import { defineJob } from './job-definition.js';
import { contactRequestPayload } from './payloads/operations.js';

/**
 * The `notify` queue's job for the public contact form, kept apart from the
 * main registry and spread into it.
 *
 * A second click on "send" joins the first while it waits. Nothing else holds
 * the message, so it is retried for about two hours (a minute, two, four, …)
 * instead of the queue's usual seven minutes: a longer Telegram outage, or a
 * worker that is not configured yet, must not lose somebody who wrote to us.
 */
export const CONTACT_JOBS = {
  'contact-request': defineJob({
    queue: 'notify',
    payload: contactRequestPayload,
    dedupe: (p) => [digestIds([p.email, p.name, p.message])],
    overrides: { attempts: 8 },
  }),
};
