import { createIfiClient, type IfiClient } from '@ifi/sdk';
import { FakeClock, MockIfiServer } from '@ifi/sdk/testing';
import { describe, expect, it } from 'vitest';

import { AppError } from '../../common/errors/app-error.js';
import { silentLog } from '../../common/logging/log-sink.js';
import type { JobsService } from '../../infrastructure/queue/jobs.service.js';
import { MemoryKeyValueStore } from '../../testing/memory-key-value-store.js';
import { testConfig } from '../../testing/test-config.js';
import { IFI_EVENT_PREFIX, IfiWebhookService } from './ifi-webhook.service.js';

const CONNECTION = {
  IFI_BASE_URL: 'https://ifi.example.com',
  IFI_CLIENT_ID: 'pintell',
  IFI_CLIENT_KEYS: JSON.stringify({
    signingKey: { kty: 'OKP', crv: 'Ed25519', x: 'eA', d: 'ZA' },
    encryptionKey: { kty: 'OKP', crv: 'X25519', x: 'eA', d: 'ZA' },
  }),
};
const EVENT = { eventId: 'evt-1', type: 'changes.available', latestSeq: '42' } as const;

async function setup(mode: 'off' | 'shadow' = 'shadow') {
  const clock = new FakeClock(new Date('2026-10-25T10:00:00.000Z'));
  const server = await MockIfiServer.create({ clock });
  const registered = await server.registerClient();
  const client: IfiClient = createIfiClient(server.clientOptions(registered));
  const events = new MemoryKeyValueStore(() => clock.now());
  const queued: object[] = [];
  let failEnqueue: Error | null = null;
  const jobs: Pick<JobsService, 'enqueue'> = {
    enqueue: (queue, name, input, options) => {
      if (failEnqueue !== null) {
        return Promise.reject(failEnqueue);
      }
      queued.push({ queue, name, input, options });
      return Promise.resolve({ id: 'job', queue, name, deduplicated: false });
    },
  };
  const announced: string[] = [];
  const status = {
    announce: (seq: string) => {
      announced.push(seq);
      return Promise.resolve();
    },
  };
  const config = testConfig(mode === 'off' ? {} : { ...CONNECTION, MIRROR_MODE: mode });
  const service = new IfiWebhookService(client, events, jobs, status, config, silentLog);
  const deliver = async (
    event: Readonly<Record<string, string>> = EVENT,
    clientId = registered.clientId,
  ) => {
    const delivery = await server.webhookDelivery(clientId, event);
    return service.receive(Buffer.from(delivery.body), delivery.headers);
  };
  return {
    server,
    registered,
    service,
    events,
    queued,
    announced,
    deliver,
    failWith: (error: Error) => {
      failEnqueue = error;
    },
  };
}

describe('IfiWebhookService', () => {
  it('verifies a delivery, queues one debounced pull and records the announced sequence', async () => {
    const { deliver, queued, announced, events } = await setup();
    await deliver();
    expect(queued).toEqual([
      {
        queue: 'mirror',
        name: 'mirror-pull',
        input: { trigger: 'webhook' },
        options: { delayMs: 2000 },
      },
    ]);
    expect(announced).toEqual(['42']);
    expect(events.entries.has(`${IFI_EVENT_PREFIX}evt-1`)).toBe(true);
  });

  it('acknowledges a redelivered event without queueing again', async () => {
    const { deliver, queued } = await setup();
    await deliver();
    await deliver();
    expect(queued).toHaveLength(1);
  });

  it('answers 401 to anything not sealed for Pintell by the aggregator', async () => {
    const { service, server, deliver } = await setup();
    const other = await server.registerClient();
    await expect(deliver(EVENT, other.clientId)).rejects.toMatchObject({
      code: 'webhook_invalid',
      status: 401,
    });
    const response = await server.sealedResponse(other.clientId, { ...EVENT }, 'req-1');
    await expect(service.receive(Buffer.from(response), {})).rejects.toBeInstanceOf(AppError);
    await expect(service.receive(Buffer.from('not a jwe'), {})).rejects.toMatchObject({
      status: 401,
    });
    await expect(service.receive(undefined, {})).rejects.toMatchObject({ status: 401 });
  });

  it('forgets the event when the pull cannot be queued, so the redelivery counts', async () => {
    const { deliver, events, failWith } = await setup();
    failWith(new Error('redis down'));
    await expect(deliver()).rejects.toThrow('redis down');
    expect(events.entries.size).toBe(0);
  });

  it('does not exist while the mirror is off', async () => {
    const { deliver, queued } = await setup('off');
    await expect(deliver()).rejects.toMatchObject({ status: 404 });
    expect(queued).toEqual([]);
  });
});
