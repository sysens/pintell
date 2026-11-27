import { EXPERT_LOOKUP_DAILY_LIMIT, type ExpertLookup } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { ORG } from '../search/testing/search-fakes.js';
import { principal } from '../search/testing/search-service-fakes.js';
import type { LookupRun, LookupSubject } from './expert-lookup.repository.js';
import { ExpertLookupService } from './expert-lookup.service.js';

const EXPERT_ID = 'a2c118f3-681f-4c52-bd06-ea8123068e1c';
const now = new Date('2026-11-27T09:00:00.000Z');

const found = (checkedAt: string): ExpertLookup => ({
  positions: [
    {
      title: 'Resident Engineer',
      employer: 'Consult JV',
      location: null,
      startDate: '2025-09',
      description: null,
    },
  ],
  project: null,
  workEmail: {
    address: 't.expert@consult.example',
    status: 'verified',
    provider: 'provider-a',
    confirmedBy: null,
    atEmployer: null,
  },
  personalEmail: null,
  checkedAt,
});

function setUp(
  options: {
    subject?: LookupSubject | null;
    run?: LookupRun;
    usedToday?: number;
    enabled?: boolean;
  } = {},
) {
  const queued: { queue: string; name: string; input: object }[] = [];
  const marked: string[] = [];
  const countedSince: Date[] = [];
  const service = new ExpertLookupService(
    {
      find: () =>
        Promise.resolve(
          options.subject === undefined
            ? { hasProfileAddress: true, lookup: null }
            : options.subject,
        ),
      run: () => Promise.resolve(options.run ?? { state: 'idle', failureCode: null }),
      markRunning: (expertId) => Promise.resolve(void marked.push(expertId)),
      lookedUpSince: (_organization, since) => {
        countedSince.push(since);
        return Promise.resolve(options.usedToday ?? 0);
      },
    },
    {
      enqueue: (queue: string, name: string, input: object) => {
        queued.push({ queue, name, input });
        return Promise.resolve({ jobId: 'job_1', deduplicated: false });
      },
    } as never,
    { expertLookupEnabled: options.enabled ?? true },
  );
  return { service, queued, marked, countedSince };
}

describe('GET /v1/experts/:id/lookup', () => {
  it('offers a lookup of an expert nothing is known about, within the day`s allowance', async () => {
    const { service, countedSince } = setUp({ usedToday: 3 });
    expect(await service.get(principal, EXPERT_ID, now)).toEqual({
      available: true,
      lookup: null,
      state: 'idle',
      failureCode: null,
      canRequest: true,
      remainingToday: EXPERT_LOOKUP_DAILY_LIMIT - 3,
    });
    // The allowance is a UTC day's: what was looked up since its midnight counts.
    expect(countedSince).toEqual([new Date('2026-11-27T00:00:00.000Z')]);
  });

  it('shows what was found and offers no second lookup while it is recent', async () => {
    const recent = found('2026-11-20T09:00:00.000Z');
    const shown = await setUp({ subject: { hasProfileAddress: true, lookup: recent } }).service.get(
      principal,
      EXPERT_ID,
      now,
    );
    expect(shown).toMatchObject({ lookup: recent, canRequest: false });
    const old = found('2026-10-01T09:00:00.000Z');
    expect(
      await setUp({ subject: { hasProfileAddress: true, lookup: old } }).service.get(
        principal,
        EXPERT_ID,
        now,
      ),
    ).toMatchObject({ lookup: old, canRequest: true });
  });

  it('offers nothing while one is under way, without an address to look up by, or without a provider', async () => {
    const running = setUp({ run: { state: 'running', failureCode: null } });
    expect(await running.service.get(principal, EXPERT_ID, now)).toMatchObject({
      state: 'running',
      canRequest: false,
    });
    const unlinked = setUp({ subject: { hasProfileAddress: false, lookup: null } });
    expect(await unlinked.service.get(principal, EXPERT_ID, now)).toMatchObject({
      canRequest: false,
    });
    const disabled = setUp({ enabled: false });
    expect(await disabled.service.get(principal, EXPERT_ID, now)).toMatchObject({
      available: false,
      canRequest: false,
    });
  });

  it('says why the last lookup failed, and answers 404 for no such expert', async () => {
    const failed = setUp({ run: { state: 'failed', failureCode: 'service_unavailable' } });
    expect(await failed.service.get(principal, EXPERT_ID, now)).toMatchObject({
      state: 'failed',
      failureCode: 'service_unavailable',
      canRequest: true,
    });
    await expect(
      setUp({ subject: null }).service.get(principal, EXPERT_ID, now),
    ).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('POST /v1/experts/:id/lookup', () => {
  it('queues a lookup for the asking organization and member, and shows it as under way', async () => {
    const { service, queued, marked } = setUp({ usedToday: 5 });
    expect(await service.request(principal, EXPERT_ID, 'uz', now)).toEqual({
      status: 'queued',
      remainingToday: EXPERT_LOOKUP_DAILY_LIMIT - 5,
    });
    expect(marked).toEqual([EXPERT_ID]);
    expect(queued).toEqual([
      {
        queue: 'extract',
        name: 'lookup-expert',
        input: {
          expertId: EXPERT_ID,
          organizationId: ORG,
          userId: principal.userId,
          locale: 'uz',
        },
      },
    ]);
  });

  it('pays for nothing twice: a recent lookup stands and one under way is joined', async () => {
    const recent = setUp({
      subject: { hasProfileAddress: true, lookup: found('2026-11-26T09:00:00.000Z') },
    });
    const running = setUp({ run: { state: 'running', failureCode: null } });
    for (const { service } of [recent, running]) {
      expect(await service.request(principal, EXPERT_ID, 'en', now)).toMatchObject({
        status: 'up_to_date',
      });
    }
    expect([...recent.queued, ...running.queued]).toEqual([]);
  });

  it('queues nothing when the allowance is spent or the profile has no address', async () => {
    const spent = setUp({ usedToday: EXPERT_LOOKUP_DAILY_LIMIT });
    expect(await spent.service.request(principal, EXPERT_ID, 'en', now)).toEqual({
      status: 'limit_reached',
      remainingToday: 0,
    });
    const unlinked = setUp({ subject: { hasProfileAddress: false, lookup: null } });
    expect(await unlinked.service.request(principal, EXPERT_ID, 'en', now)).toMatchObject({
      status: 'no_profile',
    });
    expect([...spent.queued, ...unlinked.queued, ...spent.marked, ...unlinked.marked]).toEqual([]);
  });

  it('answers 503 without a provider and 404 for no such expert', async () => {
    const disabled = setUp({ enabled: false });
    await expect(disabled.service.request(principal, EXPERT_ID, 'en', now)).rejects.toMatchObject({
      status: 503,
    });
    expect(disabled.queued).toEqual([]);
    await expect(
      setUp({ subject: null }).service.request(principal, EXPERT_ID, 'en', now),
    ).rejects.toMatchObject({ status: 404 });
  });
});
