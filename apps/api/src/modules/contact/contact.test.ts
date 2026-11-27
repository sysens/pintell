import { CONTACT_REQUEST_LIMITS, contactRequestBodySchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { RATE_LIMITS } from '../../common/rate-limit/rate-limit.policies.js';
import { type ContactJobProducer, receiveContactRequest } from './contact.service.js';

const now = new Date('2026-11-27T09:05:00.000Z');

interface Queued {
  queue: string;
  name: string;
  input: object;
  options: object | undefined;
}

function producer(): { jobs: ContactJobProducer; queued: Queued[] } {
  const queued: Queued[] = [];
  return {
    queued,
    jobs: {
      enqueue: (queue, name, input, options) => {
        queued.push({ queue, name, input, options });
        return Promise.resolve({ id: 'job-1', queue, name, deduplicated: false });
      },
    },
  };
}

const form = { name: ' Jane Doe ', email: 'jane@pearl.test', message: ' Hello ', locale: 'ru' };

describe('contact request body', () => {
  it('trims the text, defaults an absent message and keeps the language', () => {
    expect(contactRequestBodySchema.parse(form)).toEqual({
      name: 'Jane Doe',
      email: 'jane@pearl.test',
      message: 'Hello',
      locale: 'ru',
    });
    const withoutMessage = { name: form.name, email: form.email, locale: form.locale };
    expect(contactRequestBodySchema.parse(withoutMessage).message).toBe('');
  });

  it('refuses a missing name, a malformed address, an unknown language and oversized fields', () => {
    const refused = (overrides: object) =>
      !contactRequestBodySchema.safeParse({ ...form, ...overrides }).success;
    expect(refused({ name: '   ' })).toBe(true);
    expect(refused({ email: 'jane at pearl' })).toBe(true);
    expect(refused({ locale: 'de' })).toBe(true);
    expect(refused({ name: 'x'.repeat(CONTACT_REQUEST_LIMITS.name + 1) })).toBe(true);
    expect(refused({ message: 'x'.repeat(CONTACT_REQUEST_LIMITS.message + 1) })).toBe(true);
    expect(refused({ message: 'x'.repeat(CONTACT_REQUEST_LIMITS.message) })).toBe(false);
  });
});

describe('receiveContactRequest', () => {
  it('queues the message for the notify worker with the request id', async () => {
    const { jobs, queued } = producer();
    const body = contactRequestBodySchema.parse(form);
    await expect(receiveContactRequest(jobs, body, 'req-1', now)).resolves.toBe(true);
    expect(queued).toEqual([
      {
        queue: 'notify',
        name: 'contact-request',
        input: {
          name: 'Jane Doe',
          email: 'jane@pearl.test',
          message: 'Hello',
          locale: 'ru',
          receivedAt: '2026-11-27T09:05:00.000Z',
        },
        options: { requestId: 'req-1' },
      },
    ]);
  });

  it('drops a submission that filled the hidden field, without queuing anything', async () => {
    const { jobs, queued } = producer();
    const body = contactRequestBodySchema.parse({ ...form, website: 'https://spam.test' });
    await expect(receiveContactRequest(jobs, body, 'req-2', now)).resolves.toBe(false);
    expect(queued).toEqual([]);
  });

  it('lets a Redis outage fail the request instead of reporting a message as sent', async () => {
    const jobs: ContactJobProducer = {
      enqueue: () => Promise.reject(new Error('task_dispatch_failed')),
    };
    const body = contactRequestBodySchema.parse(form);
    await expect(receiveContactRequest(jobs, body, 'req-3', now)).rejects.toThrow(
      'task_dispatch_failed',
    );
  });
});

describe('contact rate limit', () => {
  it('is far tighter than the anonymous default and blocks for the whole window', () => {
    const { contact } = RATE_LIMITS;
    expect(contact.limit).toBeLessThanOrEqual(5);
    expect(contact.ttlMs).toBeGreaterThanOrEqual(10 * 60_000);
    expect(contact.blockMs).toBeGreaterThanOrEqual(contact.ttlMs);
    expect(contact.limit / contact.ttlMs).toBeLessThan(
      RATE_LIMITS.default.limit / RATE_LIMITS.default.ttlMs / 100,
    );
  });
});
