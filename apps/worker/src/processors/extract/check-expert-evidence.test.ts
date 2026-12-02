import { type EvidenceProfile, EvidenceReader } from '@pintell/ai';
import type { ErrorCode, StoredExpertEvidence } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import { describe, expect, it } from 'vitest';

import { FixedClock, testContext } from '../../testing/fakes.js';
import { answer, ScriptedClaude } from './__fixtures__/claude.js';
import { MemoryQuota } from './__fixtures__/memory-quota.js';
import { MemorySpendLedger } from './__fixtures__/memory-spend-ledger.js';
import { CheckExpertEvidenceHandler } from './check-expert-evidence.handler.js';
import { EvidenceStore } from './evidence-store.js';
import { ExpertSearchStore, type PendingSearch } from './expert-search-store.js';
import { SpendGuard } from './spend-cap.js';

const now = new Date('2026-11-27T09:00:00.000Z');
const context = testContext({ queue: 'extract', name: 'check-expert-evidence' });

const payload: JobPayload<'check-expert-evidence'> = {
  searchId: 'search-1',
  organizationId: 'org-1',
  positionId: 'p1',
  title: 'Team Leader / Senior Highway Engineer',
  requirements: [
    { id: 'role', text: 'Works or has worked in the role the position names: Team Leader' },
    { id: 'education', text: 'Education: Degree in Civil Engineering' },
  ],
  requirementsKey: 'v1-11111111',
  expertIds: ['expert-1', 'expert-2', 'expert-gone'],
  locale: 'en',
};

const profile = (headline: string): EvidenceProfile => ({
  headline,
  about: null,
  experiences: [],
  educations: [],
  languages: [],
  certificates: [],
});

class MemoryEvidence extends EvidenceStore {
  readonly saved = new Map<string, StoredExpertEvidence>();
  readonly known = new Map<string, string>();
  /** How each check ended: null, or why nothing could be read. */
  readonly finished: (ErrorCode | null)[] = [];
  profiles(expertIds: readonly string[]): Promise<Map<string, EvidenceProfile>> {
    const held = new Map([
      ['expert-1', profile('Team Leader, road supervision')],
      ['expert-2', profile('Accountant')],
    ]);
    return Promise.resolve(new Map([...held].filter(([id]) => expertIds.includes(id))));
  }
  checked(): Promise<Map<string, string>> {
    return Promise.resolve(this.known);
  }
  save(_search: string, _position: string, expertId: string, evidence: StoredExpertEvidence) {
    this.saved.set(expertId, evidence);
    return Promise.resolve();
  }
  finish(_run: object, failure: ErrorCode | null): Promise<void> {
    this.finished.push(failure);
    return Promise.resolve();
  }
}

class OneSearch extends ExpertSearchStore {
  constructor(private readonly search: PendingSearch | null) {
    super();
  }
  find(): Promise<PendingSearch | null> {
    return Promise.resolve(this.search);
  }
  earlierReading(): Promise<null> {
    return Promise.resolve(null);
  }
  finish(): Promise<void> {
    return Promise.resolve();
  }
  fail(): Promise<void> {
    return Promise.resolve();
  }
}

const SEARCH: PendingSearch = {
  id: 'search-1',
  organizationId: 'org-1',
  documentId: 'doc-1',
  readAt: now,
};

function reply(items: readonly object[]) {
  return {
    ...answer(),
    content: [{ type: 'text' as const, text: JSON.stringify({ items }), citations: null }],
  };
}

const found = reply([
  { id: 'role', status: 'met', quote: 'Team Leader, road supervision', reason: 'Leads teams.' },
  { id: 'education', status: 'unknown', quote: '', reason: 'No degree listed.' },
]);
const other = reply([
  { id: 'role', status: 'not_met', quote: 'Accountant', reason: 'Another profession.' },
  // Nothing of the kind is in the profile: the claim is not kept.
  { id: 'education', status: 'met', quote: 'MSc Civil Engineering', reason: 'Has a degree.' },
]);

function setup(claude: ScriptedClaude | null, options: { tokens?: number } = {}) {
  const store = new MemoryEvidence();
  const quota = new MemoryQuota(options.tokens ?? 1_000_000);
  const clock = new FixedClock(now);
  const handler = new CheckExpertEvidenceHandler(
    new OneSearch(SEARCH),
    store,
    claude === null ? null : new EvidenceReader(claude),
    quota,
    new SpendGuard(
      new MemorySpendLedger(),
      { dailyUsd: 5, monthlyUsd: 50 },
      'claude-opus-5',
      clock,
    ),
    clock,
  );
  return { handler, store, quota };
}

describe('CheckExpertEvidenceHandler', () => {
  it('reads each candidate that has a profile and keeps what the profile backs', async () => {
    const claude = new ScriptedClaude(found, other);
    const { handler, store, quota } = setup(claude);
    const result = await handler.handle(payload, context);
    expect(result).toMatchObject({ checked: 2, failures: 0 });
    expect(claude.requests).toHaveLength(2);
    expect(store.saved.get('expert-1')).toMatchObject({
      requirementsKey: 'v1-11111111',
      checkedAt: now.toISOString(),
      items: [
        { requirement: 'role', outcome: 'met', quote: 'Team Leader, road supervision' },
        { requirement: 'education', outcome: 'unknown', quote: null },
      ],
    });
    expect(store.saved.get('expert-2')?.items).toEqual([
      { requirement: 'role', outcome: 'unmet', quote: 'Accountant', reason: 'Another profession.' },
      { requirement: 'education', outcome: 'unknown', quote: null, reason: '' },
    ]);
    // Paid from the organization's budget once, and no longer under way.
    expect(quota.settled).toHaveLength(1);
    expect(quota.released).toEqual([]);
    expect(store.finished).toEqual([null]);
  });

  it('does not read again a candidate checked for this wording of the requirements', async () => {
    const claude = new ScriptedClaude(other);
    const { handler, store } = setup(claude);
    store.known.set('expert-1', 'v1-11111111');
    // Checked for another wording: read again.
    store.known.set('expert-2', 'v1-22222222');
    expect(await handler.handle(payload, context)).toMatchObject({ checked: 1 });
    expect(claude.requests).toHaveLength(1);
    expect([...store.saved.keys()]).toEqual(['expert-2']);
  });

  it('asks nothing when everyone shown was checked', async () => {
    const claude = new ScriptedClaude();
    const { handler, store, quota } = setup(claude);
    store.known.set('expert-1', 'v1-11111111');
    store.known.set('expert-2', 'v1-11111111');
    expect(await handler.handle(payload, context)).toEqual({ skipped: 'nothing to check' });
    expect(quota.settled).toEqual([]);
    expect(store.finished).toEqual([null]);
  });

  it('says why when the organization’s token budget cannot hold the check', async () => {
    const claude = new ScriptedClaude();
    const { handler, store } = setup(claude, { tokens: 100 });
    expect(await handler.handle(payload, context)).toEqual({
      status: 'failed',
      code: 'quota_exhausted',
    });
    expect(claude.requests).toEqual([]);
    expect(store.finished).toEqual(['quota_exhausted']);
  });

  it('fails the check, and gives the tokens back, when the model answers nothing usable', async () => {
    const broken = {
      ...answer(),
      content: [{ type: 'text' as const, text: 'no', citations: null }],
    };
    const { handler, store, quota } = setup(new ScriptedClaude(broken, broken));
    expect(await handler.handle(payload, context)).toMatchObject({ checked: 0, failures: 2 });
    expect(store.saved.size).toBe(0);
    expect(quota.settled).toHaveLength(1);
    expect(store.finished).toEqual(['service_unavailable']);
  });

  it('is unavailable without a model, and refuses another organization’s search', async () => {
    const { handler, store } = setup(null);
    expect(await handler.handle(payload, context)).toEqual({
      status: 'failed',
      code: 'service_unavailable',
    });
    expect(store.finished).toEqual(['service_unavailable']);
    const foreign = setup(new ScriptedClaude());
    await expect(
      foreign.handler.handle({ ...payload, organizationId: 'org-2' }, context),
    ).rejects.toThrow(/not organization org-2/u);
  });
});
