import { describe, expect, it } from 'vitest';

import { noticeDeleteDecision, teamLeadDeleteDecision } from './delete-policy.js';
import { feedMayUnlink, planDocument, planLinks, textChanged } from './document-plan.js';
import { parseChange } from './feed.js';
import { contentChanged, noticeColumns } from './notice-columns.js';
import {
  documentState,
  notice,
  NOW,
  storedDocument,
  storedNotice,
  TOR_ID,
} from './__fixtures__/feed-samples.js';
import { MemoryMirrorReads } from './__fixtures__/memory-reads.js';
import { emptyData } from './__fixtures__/memory-data.js';

async function local(overrides: Parameters<typeof storedNotice>[0] = {}) {
  const data = emptyData();
  data.notices.set('N', storedNotice({ id: 'N', ...overrides }));
  const found = (await new MemoryMirrorReads(data).notices(['N'])).get('N');
  if (found === undefined) {
    throw new Error('stored notice not read back');
  }
  return found;
}

describe('noticeColumns', () => {
  it('maps the feed onto the aggregator-owned columns and nothing Pintell owns', () => {
    const { insert, update } = noticeColumns(
      notice({
        estimatedValue: '1250000.5',
        currency: 'USD',
        bodyHtml: '<p onclick="x()">Body</p>',
      }),
      null,
      NOW,
    );
    expect(insert).toMatchObject({ id: 'OP00412345', source: 'worldbank' });
    expect(update).toMatchObject({
      noticeType: 'Request for Expression of Interest',
      deadlineAt: new Date('2026-11-01T12:00:00.000Z'),
      procurementMethodCode: 'QCBS',
      estimatedValue: '1250000.50',
      currency: 'USD',
      categorySource: 'rules',
      lastSyncedAt: NOW,
      upstreamDeletedAt: null,
    });
    expect(update.bodyHtml).toBe('<p>Body</p>');
    for (const owned of ['provenance', 'createdByUserId', 'funderName', 'bodyRaw', 'contentHash']) {
      expect(update).not.toHaveProperty(owned);
    }
  });

  it('stores countries in one spelling, whichever bank wrote them', () => {
    const ebrd = noticeColumns(notice({ country: 'Turkey', countries: ['Turkey'] }), null, NOW);
    expect(ebrd.update).toMatchObject({ country: 'Turkiye', countries: ['Turkiye'] });
    const listed = noticeColumns(
      notice({ country: 'Côte d’Ivoire', countries: ['Côte d’Ivoire', 'Bénin', "Cote d'Ivoire"] }),
      null,
      NOW,
    );
    expect(listed.insert).toMatchObject({
      country: "Cote d'Ivoire",
      countries: ["Cote d'Ivoire", 'Benin'],
    });
    expect(noticeColumns(notice({ country: null, countries: [] }), null, NOW).update).toMatchObject(
      { country: null, countries: [] },
    );
  });

  it("stores the notice's own page and a call's planned opening, null when the feed sends neither", () => {
    const page =
      'https://www.adb.org/sites/default/files/tenders/ifb-m-p-03-01-e-057258-001-ban-0_1.pdf';
    const sent = noticeColumns(
      notice({ sourceUrl: page, plannedOpeningDate: '2027-03-04' }),
      null,
      NOW,
    );
    expect(sent.update).toMatchObject({ sourceUrl: page, plannedOpeningDate: '2027-03-04' });
    expect(noticeColumns(notice(), null, NOW).update).toMatchObject({
      sourceUrl: null,
      plannedOpeningDate: null,
    });
  });

  it("stores a regional notice's region label, null for a country notice or an older feed", () => {
    const regional = noticeColumns(
      notice({ countries: [], country: null, scope: 'regional', regionLabel: 'Regional: Pacific' }),
      null,
      NOW,
    );
    expect(regional.update).toMatchObject({ regionLabel: 'Regional: Pacific', countries: [] });
    expect(noticeColumns(notice({ scope: 'regional' }), null, NOW).update).toMatchObject({
      regionLabel: 'Regional',
    });
    // A label without the scope is not a regional notice.
    expect(noticeColumns(notice({ regionLabel: 'Regional' }), null, NOW).update).toMatchObject({
      regionLabel: null,
    });
    expect(noticeColumns(notice(), null, NOW).update).toMatchObject({ regionLabel: null });
  });

  it('drops a budget that cannot be stored instead of storing it wrong', () => {
    const tooBig = noticeColumns(
      notice({ estimatedValue: '1'.repeat(17), currency: 'USD' }),
      null,
      NOW,
    );
    const noCurrency = noticeColumns(notice({ estimatedValue: '10', currency: 'Som' }), null, NOW);
    expect(tooBig.update).toMatchObject({ estimatedValue: null, currency: null });
    expect(noCurrency.update).toMatchObject({ estimatedValue: null, currency: null });
  });

  it('leaves a category a person, a model or an agent set; unknown withdraws only a rules answer', async () => {
    for (const categorySource of ['manual', 'ai', 'agent'] as const) {
      for (const category of ['construction', 'unknown'] as const) {
        const { update } = noticeColumns(
          notice({ category }),
          await local({ categorySource }),
          NOW,
        );
        expect(update).not.toHaveProperty('category');
      }
    }
    // The feed's own earlier rules verdict, withdrawn: AIIB-722a58d043b5a0516a6e666b was
    // `construction` at 0.111 from the "Health Infrastructure" sector label (2026-11-30).
    const withdrawn = noticeColumns(notice({ category: 'unknown' }), await local(), NOW);
    expect(withdrawn.update).toMatchObject({ category: 'unknown', categorySource: null });
    // An answer with no recorded source stays, as the syncs kept it.
    const sourceless = noticeColumns(
      notice({ category: 'unknown' }),
      await local({ categorySource: null }),
      NOW,
    );
    expect(sourceless.update).not.toHaveProperty('category');
    const rules = noticeColumns(notice({ category: 'construction' }), await local(), NOW);
    expect(rules.update).toMatchObject({
      category: 'construction',
      subcategory: null,
      consultingAudience: null,
    });
  });

  it('calls a notice updated only when its content moved', async () => {
    const stored = await local();
    expect(contentChanged(notice({ contentChangedAt: '2026-10-02T08:00:00.000Z' }), stored)).toBe(
      false,
    );
    expect(contentChanged(notice({ contentChangedAt: '2026-10-03T08:00:00.000Z' }), stored)).toBe(
      true,
    );
  });
});

describe('document planning', () => {
  it('creates a row under the aggregator id only for a document Pintell never saw', () => {
    const plan = planDocument(documentState({ url: null, origin: 'captured' }), null);
    expect(plan).toMatchObject({
      action: 'insert',
      id: TOR_ID,
      row: { sourceKey: `ifi:${TOR_ID}`, url: null },
    });
    expect(planDocument(documentState({ url: null, origin: 'mirrored' }), null).action).toBe(
      'conflict',
    );
  });

  it('updates a matched row in place, keeping its bytes only while they are the same version', () => {
    const row = storedDocument();
    const local = {
      id: row.id ?? '',
      ifiId: null,
      url: row.url ?? null,
      sha256: row.sha256 ?? null,
      storageKey: row.storageKey ?? null,
      status: row.status,
      kind: row.kind,
      textChars: row.textChars,
      hasText: true,
    };
    const same = planDocument(documentState(), { local, matchedBy: 'url' });
    expect(same).toMatchObject({ action: 'update', id: row.id, set: { ifiId: TOR_ID } });
    expect(same.action === 'update' && 'storageKey' in same.set).toBe(false);
    const moved = planDocument(documentState({ sha256: 'b'.repeat(64) }), {
      local,
      matchedBy: 'url',
    });
    expect(moved).toMatchObject({ action: 'update', set: { storageKey: null } });
    expect(textChanged(documentState(), local)).toBe(false);
    expect(textChanged(documentState({ textChars: 12 }), local)).toBe(true);
    expect(textChanged(documentState({ text: null }), local)).toBe(true);
  });

  it('removes only the links the feed owns, and none from a manual notice', () => {
    const local = [
      { documentId: 'a', kind: 'tor' as const, linkText: null, removable: true, label: 'a' },
      { documentId: 'b', kind: 'other' as const, linkText: null, removable: false, label: 'b' },
    ];
    expect(planLinks([], local, true)).toEqual({ upsert: [], remove: ['a'] });
    expect(planLinks([], local, false)).toEqual({ upsert: [], remove: [] });
    expect(planLinks([{ documentId: 'a', kind: 'tor', linkText: null }], local, true)).toEqual({
      upsert: [],
      remove: [],
    });
  });

  it("leaves Pintell's own files on a notice: uploads and console uploads", () => {
    expect(feedMayUnlink(null, null)).toBe(true);
    expect(feedMayUnlink(null, 'ifi:0193b0c4-0000-7000-8000-000000000001')).toBe(true);
    expect(feedMayUnlink(null, 'adb:ADB-CSRN-120545:file-1')).toBe(true);
    expect(feedMayUnlink('org-1', null)).toBe(false);
    expect(feedMayUnlink(null, 'console:db05da3f-cb45-48ad-92a9-3430ef71848d')).toBe(false);
    // ECEPP section files are the feed's since the aggregator captures them (2026-12).
    expect(feedMayUnlink(null, 'ebrd:EBRD-41178046:4117:0')).toBe(true);
    expect(feedMayUnlink(null, 'ebrd:EBRD-45789053:36306236:0!/Section VI/VI-1.pdf')).toBe(true);
  });
});

describe('delete policy', () => {
  it('keeps manual and referenced notices and enriched team leads', () => {
    expect(noticeDeleteDecision(null, [])).toEqual({ action: 'absent' });
    expect(noticeDeleteDecision({ provenance: 'manual' }, [])).toEqual({
      action: 'keep',
      reason: 'manual',
    });
    expect(noticeDeleteDecision({ provenance: 'feed' }, ['declarations'])).toMatchObject({
      action: 'keep',
    });
    expect(noticeDeleteDecision({ provenance: 'feed' }, [])).toEqual({ action: 'delete' });
    expect(teamLeadDeleteDecision({ enriched: true })).toMatchObject({ action: 'keep' });
    expect(teamLeadDeleteDecision({ enriched: false })).toEqual({ action: 'delete' });
  });
});

describe('parseChange', () => {
  it('checks every state against the aggregator contract and skips what it cannot read', () => {
    expect(parseChange({ seq: '1', entity: 'notice', id: 'N', op: 'delete' })).toEqual({
      kind: 'delete',
      seq: '1',
      id: 'N',
      entity: 'notice',
    });
    expect(parseChange({ seq: '2', entity: 'rule', id: 'R', op: 'delete' })).toMatchObject({
      kind: 'skipped',
      reason: 'unknown_entity',
    });
    const invalid = parseChange({
      seq: '3',
      entity: 'notice',
      id: 'N',
      op: 'upsert',
      data: { id: 'N', title: 987654 },
    });
    expect(invalid).toMatchObject({ kind: 'skipped', reason: 'invalid_state' });
    // Paths and issue codes only: a value from the feed never reaches a log line.
    expect(JSON.stringify(invalid)).not.toContain('987654');
  });
});
