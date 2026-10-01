import type { IncomingHttpHeaders } from 'node:http';

import { Webhook } from 'svix';
import { describe, expect, it, vi } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import { MemoryKeyValueStore } from '../../testing/memory-key-value-store.js';
import { TEST_WEBHOOK_SECRET } from '../../testing/test-config.js';
import type { AccountSync } from './clerk-event-router.js';
import { ClerkWebhookService } from './clerk-webhook.service.js';
import { ClerkWebhookVerifier } from './clerk-webhook.verifier.js';
import { WEBHOOK_KEY_PREFIX, WebhookIdempotency } from './webhook-idempotency.js';

function fakeSync(): AccountSync & Record<keyof AccountSync, ReturnType<typeof vi.fn>> {
  return {
    reconcileUser: vi.fn(() => Promise.resolve()),
    removeUser: vi.fn(() => Promise.resolve()),
    reconcileOrganization: vi.fn(() => Promise.resolve()),
    removeOrganization: vi.fn(() => Promise.resolve()),
    reconcileMembership: vi.fn(() => Promise.resolve()),
  };
}

function delivery(
  id: string,
  event: object,
  options: { secret?: string; sentAt?: Date; tamper?: boolean } = {},
): { body: Buffer; headers: IncomingHttpHeaders } {
  const payload = JSON.stringify(event);
  const sentAt = options.sentAt ?? new Date();
  const signature = new Webhook(options.secret ?? TEST_WEBHOOK_SECRET).sign(id, sentAt, payload);
  const body = Buffer.from(options.tamper === true ? payload.replace('user_1', 'user_2') : payload);
  return {
    body,
    headers: {
      'svix-id': id,
      'svix-timestamp': String(Math.floor(sentAt.getTime() / 1000)),
      'svix-signature': signature,
    },
  };
}

function setup() {
  const sync = fakeSync();
  const store = new MemoryKeyValueStore();
  const service = new ClerkWebhookService(
    new ClerkWebhookVerifier(TEST_WEBHOOK_SECRET),
    new WebhookIdempotency(store, silentLog),
    sync,
    silentLog,
  );
  return { sync, store, service };
}

const userCreated = { type: 'user.created', object: 'event', data: { id: 'user_1' } };

async function failure(promise: Promise<void>): Promise<AppError | null> {
  return promise.then(
    () => null,
    (error: Error) => (error instanceof AppError ? error : null),
  );
}

describe('ClerkWebhookService', () => {
  it('reconciles the user named by a verified event and remembers the delivery', async () => {
    const { service, sync, store } = setup();
    const { body, headers } = delivery('msg_1', userCreated);
    await service.handle(body, headers);
    expect(sync.reconcileUser).toHaveBeenCalledWith('user_1');
    expect(await store.get(`${WEBHOOK_KEY_PREFIX}msg_1`)).toBe('done');
  });

  it('acknowledges a redelivery without running the handler again', async () => {
    const { service, sync } = setup();
    const { body, headers } = delivery('msg_1', userCreated);
    await service.handle(body, headers);
    await service.handle(body, headers);
    expect(sync.reconcileUser).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a tampered body', delivery('msg_2', userCreated, { tamper: true })],
    [
      'a signature from another secret',
      delivery('msg_3', userCreated, { secret: 'whsec_c2VjcmV0LW90aGVyLXNlY3JldC0xMjM0NQ==' }),
    ],
    [
      'a replayed old delivery',
      delivery('msg_4', userCreated, { sentAt: new Date(Date.now() - 10 * 60_000) }),
    ],
  ])('rejects %s with 400 webhook_invalid', async (_case, { body, headers }) => {
    const { service, sync } = setup();
    const error = await failure(service.handle(body, headers));
    expect(error).toMatchObject({ code: 'webhook_invalid', status: 400 });
    expect(sync.reconcileUser).not.toHaveBeenCalled();
  });

  it('rejects a delivery without Svix headers or body', async () => {
    const { service } = setup();
    const { body } = delivery('msg_5', userCreated);
    expect(await failure(service.handle(body, {}))).toMatchObject({ code: 'webhook_invalid' });
    const { headers } = delivery('msg_5', userCreated);
    expect(await failure(service.handle(undefined, headers))).toMatchObject({
      code: 'webhook_invalid',
    });
  });

  it('maps every mirrored event type to its reconcile', async () => {
    const { service, sync } = setup();
    const events: [string, object][] = [
      ['user.updated', { id: 'user_1' }],
      ['user.deleted', { id: 'user_1', deleted: true, object: 'user' }],
      ['organization.created', { id: 'org_1', name: 'Acme' }],
      ['organization.deleted', { id: 'org_1', deleted: true }],
      [
        'organizationMembership.updated',
        {
          organization: { id: 'org_1' },
          public_user_data: { user_id: 'user_7' },
          role: 'org:admin',
        },
      ],
    ];
    for (const [index, [type, data]] of events.entries()) {
      const { body, headers } = delivery(`msg_map_${index}`, { type, object: 'event', data });
      await service.handle(body, headers);
    }
    expect(sync.reconcileUser).toHaveBeenCalledWith('user_1');
    expect(sync.removeUser).toHaveBeenCalledWith('user_1');
    expect(sync.reconcileOrganization).toHaveBeenCalledWith('org_1');
    expect(sync.removeOrganization).toHaveBeenCalledWith('org_1');
    expect(sync.reconcileMembership).toHaveBeenCalledWith('org_1', 'user_7');
  });

  it('acknowledges event types it does not mirror', async () => {
    const { service, sync } = setup();
    const { body, headers } = delivery('msg_6', {
      type: 'session.created',
      object: 'event',
      data: {},
    });
    await service.handle(body, headers);
    expect(Object.values(sync).every((call) => call.mock.calls.length === 0)).toBe(true);
  });

  it('rejects a verified event whose data lacks the ids it needs', async () => {
    const { service } = setup();
    const { body, headers } = delivery('msg_7', {
      type: 'user.updated',
      object: 'event',
      data: {},
    });
    expect(await failure(service.handle(body, headers))).toMatchObject({ code: 'webhook_invalid' });
  });

  it('frees the claim when handling fails, so the redelivery is processed', async () => {
    const { service, sync } = setup();
    sync.reconcileUser.mockRejectedValueOnce(new Error('Clerk unavailable'));
    const { body, headers } = delivery('msg_8', userCreated);
    await expect(service.handle(body, headers)).rejects.toThrow('Clerk unavailable');
    await service.handle(body, headers);
    expect(sync.reconcileUser).toHaveBeenCalledTimes(2);
  });

  it('answers 409 while another replica holds the same delivery', async () => {
    const { service, store } = setup();
    await store.set(`${WEBHOOK_KEY_PREFIX}msg_9`, 'processing', 60_000);
    const { body, headers } = delivery('msg_9', userCreated);
    expect(await failure(service.handle(body, headers))).toMatchObject({
      code: 'conflict',
      status: 409,
    });
  });

  it('still processes events when the idempotency store is down', async () => {
    const { service, sync, store } = setup();
    store.failure = new Error('ECONNREFUSED');
    const { body, headers } = delivery('msg_10', userCreated);
    await service.handle(body, headers);
    expect(sync.reconcileUser).toHaveBeenCalledOnce();
  });
});
