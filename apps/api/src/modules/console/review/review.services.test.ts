import { describe, expect, it } from 'vitest';

import { silentLog } from '../../../common/logging/log-sink.js';
import {
  actor,
  AuditRecorder,
  CacheRecorder,
  FakeTransactions,
  NOW,
} from '../testing/console-fakes.js';
import type { KeyFilters, KeyRow } from './requirement-keys.repository.js';
import { type KeyStore, RequirementKeysService } from './requirement-keys.service.js';
import { type RequirementRow, toConsoleRequirement } from './requirement-rows.js';
import { type RequirementStore, RequirementsService } from './requirements.service.js';

const REQUIREMENT_ID = '0d1e2f3a-4b5c-4d6e-8f7a-9b0c1d2e3f4a';

const pendingRow: RequirementRow = {
  id: REQUIREMENT_ID,
  noticeId: 'OP00312345',
  noticeTitle: 'Supervision consultant',
  noticeCountry: 'Uzbekistan',
  noticeDeadlineDate: '2026-10-01',
  layer: 'L2',
  key: 'annual_turnover_avg',
  label: 'Average annual turnover',
  labelUz: 'O‘rtacha yillik aylanma',
  labelRu: 'Средний годовой оборот',
  expression: {
    kind: 'scalar',
    key: 'annual_turnover_avg',
    op: '>=',
    value: { amount: 5_000_000, currency: 'USD' },
  },
  appliesTo: 'single',
  isMandatory: true,
  importance: 'high',
  grounding: 'verified',
  reviewStatus: 'pending',
  confidence: 0.55,
  evidenceQuote: 'average annual turnover of USD 5 million',
  sourceDocumentId: null,
  ownerOrganizationId: null,
  runId: null,
  createdAt: new Date('2026-09-20T00:00:00Z'),
  reviewedAt: null,
  reviewNote: null,
  reviewerId: null,
  reviewerName: null,
};

function requirementSetup() {
  let row: RequirementRow = { ...pendingRow };
  const transactions = new FakeTransactions();
  const store: RequirementStore = {
    transaction: transactions.run,
    list: () => Promise.resolve({ rows: [row], total: 1 }),
    find: () => Promise.resolve(row),
    notices: (_q, limit) =>
      Promise.resolve(
        [{ noticeId: 'OP00012345', title: 'Road works', requirements: 3 }].slice(0, limit),
      ),
    review: (_id, review) => {
      row = {
        ...row,
        reviewStatus: review.decision,
        reviewNote: review.note,
        reviewedAt: review.at,
        reviewerId: review.reviewerId,
      };
      return Promise.resolve();
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  const service = new RequirementsService(store, audit, cache, silentLog);
  return { service, audit, cache, transactions };
}

describe('RequirementsService review decisions', () => {
  it('records the decision, audits it and invalidates the tender caches', async () => {
    const { service, audit, cache } = requirementSetup();
    const reviewed = await service.review(
      REQUIREMENT_ID,
      { decision: 'rejected', note: 'Quote is about the employer' },
      actor,
      NOW,
    );
    expect(reviewed).toMatchObject({
      reviewStatus: 'rejected',
      reviewNote: 'Quote is about the employer',
      reviewedAt: NOW.toISOString(),
      reviewedBy: { id: 'user_operator' },
      group: 'financial',
    });
    expect(audit.entries[0]).toMatchObject({
      action: 'requirement.review',
      targetId: REQUIREMENT_ID,
      metadata: { reviewStatus: { before: 'pending', after: 'rejected' } },
    });
    expect(cache.invalidated).toEqual([['tenders']]);
  });

  it('does not write or audit a decision that repeats the stored one', async () => {
    const { service, audit, transactions } = requirementSetup();
    await service.review(REQUIREMENT_ID, { decision: 'approved' }, actor, NOW);
    await service.review(REQUIREMENT_ID, { decision: 'approved' }, actor, NOW);
    expect(audit.actions()).toEqual(['requirement.review']);
    expect(transactions.committed).toBe(1);
  });

  it('describes the expression with the evaluating code and leaves out invalid rows', () => {
    const shown = toConsoleRequirement(pendingRow);
    expect(shown?.description).toMatch(/≥ 5\s000\s000 USD$/u);
    expect(toConsoleRequirement({ ...pendingRow, expression: { kind: 'maybe' } })).toBeNull();
  });
});

function keyRow(key: string, overrides: Partial<KeyRow> = {}): KeyRow {
  return {
    key,
    labelEn: key,
    labelUz: key,
    labelRu: key,
    description: null,
    isCanonical: false,
    active: true,
    usage: 0,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function keySetup(rows: KeyRow[]) {
  const keys = new Map(rows.map((row) => [row.key, row]));
  const repointed: [string, string][] = [];
  const listed: KeyFilters[] = [];
  const transactions = new FakeTransactions();
  const store: KeyStore = {
    transaction: transactions.run,
    list: (filters) => {
      listed.push(filters);
      return Promise.resolve([...keys.values()]);
    },
    find: (key) => Promise.resolve(keys.get(key) ?? null),
    insert: (key, write) => {
      if (keys.has(key)) {
        return Promise.resolve(false);
      }
      keys.set(key, keyRow(key, { labelEn: write.labels.en }));
      return Promise.resolve(true);
    },
    update: () => Promise.resolve(),
    setActive: (key, active) => {
      const row = keys.get(key);
      if (row !== undefined) {
        keys.set(key, { ...row, active });
      }
      return Promise.resolve();
    },
    delete: (key) => Promise.resolve(keys.delete(key)),
    repoint: (from, into) => {
      repointed.push([from, into]);
      return Promise.resolve(keys.get(from)?.usage ?? 0);
    },
  };
  const audit = new AuditRecorder();
  const cache = new CacheRecorder();
  return {
    service: new RequirementKeysService(store, audit, cache),
    keys,
    repointed,
    listed,
    audit,
    cache,
  };
}

describe('RequirementKeysService', () => {
  it('merges a runtime key into another in one transaction and deletes it', async () => {
    const { service, keys, repointed, audit, cache } = keySetup([
      keyRow('other:site_visit', { usage: 4 }),
      keyRow('specific_experience', { isCanonical: true, usage: 10 }),
    ]);
    const result = await service.merge('other:site_visit', { into: 'specific_experience' }, actor);
    expect(result.moved).toBe(4);
    expect(result.into.key).toBe('specific_experience');
    expect(repointed).toEqual([['other:site_visit', 'specific_experience']]);
    expect(keys.has('other:site_visit')).toBe(false);
    expect(audit.entries[0]).toMatchObject({
      action: 'requirement_key.merge',
      metadata: { into: 'specific_experience', moved: 4 },
    });
    expect(cache.invalidated).toEqual([['tenders']]);
  });

  it('keeps canonical keys immutable', async () => {
    const { service } = keySetup([keyRow('bid_security', { isCanonical: true })]);
    await expect(
      service.update('bid_security', { description: 'changed' }, actor),
    ).rejects.toMatchObject({ code: 'conflict', status: 409 });
    await expect(service.remove('bid_security', actor)).rejects.toMatchObject({ status: 409 });
    await expect(
      service.merge('bid_security', { into: 'other:anything' }, actor),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('refuses to delete a key in use, and deletes an unused one idempotently', async () => {
    const { service, audit } = keySetup([
      keyRow('other:used', { usage: 2 }),
      keyRow('other:unused'),
    ]);
    await expect(service.remove('other:used', actor)).rejects.toMatchObject({ status: 409 });
    await service.remove('other:unused', actor);
    await service.remove('other:unused', actor);
    expect(audit.actions()).toEqual(['requirement_key.delete']);
  });

  it('says plainly that a section cannot be stored yet', async () => {
    const { service } = keySetup([keyRow('other:site_visit')]);
    await expect(
      service.update('other:site_visit', { group: 'financial' }, actor),
    ).rejects.toMatchObject({ code: 'invalid', fields: [{ path: 'group', code: 'unsupported' }] });
  });

  it('deactivates any key, canonical included, and activates it again, auditing each', async () => {
    const { service, keys, audit, cache } = keySetup([
      keyRow('equipment', { isCanonical: true, usage: 7 }),
    ]);
    const off = await service.update('equipment', { active: false }, actor);
    expect(off.active).toBe(false);
    expect(keys.get('equipment')?.active).toBe(false);
    await service.update('equipment', { active: false }, actor);
    await service.update('equipment', { active: true }, actor);
    expect(audit.actions()).toEqual(['requirement_key.deactivate', 'requirement_key.activate']);
    expect(audit.entries[0]?.metadata).toMatchObject({ usage: 7, canonical: true });
    // Labels did not change: nothing a vendor sees moved.
    expect(cache.invalidated).toEqual([]);
  });

  it('lists inactive keys only when asked to', async () => {
    const { service, listed } = keySetup([keyRow('other:site_visit', { active: false })]);
    await service.list({});
    await service.list({ includeInactive: true });
    expect(listed).toEqual([{}, { includeInactive: true }]);
  });
});
