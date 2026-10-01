import { SOURCE_TIME_ZONES } from '@pintell/domain/tenders';
import { ADB_DEADLINE_ZONE } from '@pintell/sources/adb';
import { EBRD_DEADLINE_ZONE } from '@pintell/sources/ebrd';
import { describe, expect, it } from 'vitest';

import { sourceNotice } from '../../testing/fakes.js';
import { mapNoticeRow } from './notice-row.js';

const now = new Date('2026-09-24T08:00:00.000Z');
const created = (notice = sourceNotice()) =>
  mapNoticeRow(notice, { now, stored: null, listingRead: false });

describe('mapNoticeRow: body and deadline', () => {
  it('stores the sanitised body and keeps the raw one only for audit', () => {
    const row = created(
      sourceNotice({ bodyHtml: '<p onclick="x()">Scope</p><script>alert(1)</script>' }),
    );
    expect(row.insert.bodyHtml).toBe('<p>Scope</p>');
    expect(row.insert.bodyRaw).toContain('<script>');
  });

  it('resolves a World Bank deadline in the borrower country zone', () => {
    const row = created();
    expect(row.insert.deadlineAt?.toISOString()).toBe('2026-10-15T12:00:00.000Z');
    expect(row.insert.deadlineTimeZone).toBe('Asia/Tashkent');
    expect(row.insert.deadlinePrecision).toBe('exact');
    expect(row.insert.deadlineDate).toBe('2026-10-15');
    expect(row.insert.deadlineTimeRaw).toBe('17:00');
  });

  it('resolves an ADB deadline in Manila whatever the country, as the source states', () => {
    expect(SOURCE_TIME_ZONES.adb).toBe(ADB_DEADLINE_ZONE);
    expect(SOURCE_TIME_ZONES.ebrd).toBe(EBRD_DEADLINE_ZONE);
    const row = created(
      sourceNotice({
        id: 'ADB-CSRN-1',
        source: 'adb',
        deadlineTimeRaw: '11:59 PM',
        deadlineTimeZoneHint: ADB_DEADLINE_ZONE,
      }),
    );
    expect(row.insert.deadlineTimeZone).toBe('Asia/Manila');
    expect(row.insert.deadlineAt?.toISOString()).toBe('2026-10-15T15:59:00.000Z');
  });

  it('falls back to end of day UTC when no zone can be established', () => {
    const row = created(sourceNotice({ country: '', countries: [], deadlineTimeRaw: '' }));
    expect(row.insert.deadlinePrecision).toBe('end_of_day_utc');
    expect(row.insert.countries).toEqual([]);
    expect(row.insert.country).toBeNull();
  });

  it('records the read time for a listing source', () => {
    expect(created().insert.detailFetchedAt).toBeUndefined();
    const listing = mapNoticeRow(sourceNotice({ source: 'ebrd' }), {
      now,
      stored: null,
      listingRead: true,
    });
    expect(listing.insert.detailFetchedAt).toEqual(now);
  });

  it('stores a stated budget exactly and drops an impossible one', () => {
    const budget = created(
      sourceNotice({ estimatedValue: { amount: 1_500_000.5, currency: 'USD' } }),
    );
    expect(budget.insert.estimatedValue).toBe('1500000.50');
    expect(budget.insert.currency).toBe('USD');
    const absurd = created(sourceNotice({ estimatedValue: { amount: 1e20, currency: 'USD' } }));
    expect(absurd.insert.estimatedValue).toBeNull();
    expect(absurd.insert.currency).toBeNull();
  });
});

describe('mapNoticeRow: classification', () => {
  it('classifies a new consulting notice with its subcategory and audience', () => {
    const row = created();
    expect(row.categoryWritten).toBe(true);
    expect(row.insert.category).toBe('consulting');
    expect(row.insert.categorySource).toBe('rules');
    expect(row.insert.consultingAudience).toBe('firm');
    expect(row.insert.subcategory).not.toBeNull();
  });

  it('never gives a non-consulting notice a subcategory or audience (database constraint)', () => {
    const row = created(
      sourceNotice({
        title: 'Supply and delivery of laboratory equipment',
        description: 'Supply and delivery of laboratory equipment',
        procurementGroup: 'GO',
        procurementMethodCode: 'RFQ',
        procurementMethodName: 'Request for Quotations',
        bodyHtml: '<p>Supply of goods: laboratory equipment and furniture.</p>',
      }),
    );
    expect(row.insert.category).not.toBe('consulting');
    expect(row.insert.subcategory).toBeNull();
    expect(row.insert.subcategoryConfidence).toBeNull();
    expect(row.insert.consultingAudience).toBeNull();
  });

  it('takes the category and audience a source states outright', () => {
    const row = created(
      sourceNotice({
        source: 'adb',
        categoryHint: { category: 'consulting', rationale: 'ADB CSRN listing' },
        audienceHint: 'individual',
        procurementMethodCode: 'QCBS',
      }),
    );
    expect(row.insert).toMatchObject({
      category: 'consulting',
      categorySource: 'rules',
      categoryConfidence: 1,
      categoryRationale: 'ADB CSRN listing',
      consultingAudience: 'individual',
    });
  });

  it('never overwrites a manual, AI or agent label on update', () => {
    for (const categorySource of ['manual', 'ai', 'agent'] as const) {
      const row = mapNoticeRow(sourceNotice(), {
        now,
        stored: { contentHash: 'old', categorySource },
        listingRead: false,
      });
      expect(row.categoryWritten).toBe(false);
      expect(row.update).not.toHaveProperty('category');
      expect(row.update).not.toHaveProperty('subcategory');
      expect(row.update).not.toHaveProperty('consultingAudience');
    }
  });

  it('does not write unknown over an answer the rules recorded before', () => {
    const silent = sourceNotice({
      title: 'Notice',
      description: 'Notice',
      projectName: '',
      procurementGroup: '',
      procurementMethodCode: '',
      procurementMethodName: '',
      bodyHtml: '',
    });
    expect(created(silent).insert).toMatchObject({ category: 'unknown', categorySource: null });
    const update = mapNoticeRow(silent, {
      now,
      stored: { contentHash: 'old', categorySource: 'rules' },
      listingRead: false,
    });
    expect(update.categoryWritten).toBe(false);
  });

  it('refreshes a rules label on update', () => {
    const row = mapNoticeRow(sourceNotice(), {
      now,
      stored: { contentHash: 'old', categorySource: 'rules' },
      listingRead: false,
    });
    expect(row.categoryWritten).toBe(true);
    expect(row.update.categoryUpdatedAt).toEqual(now);
  });
});

describe('mapNoticeRow: the opportunity model', () => {
  const details = {
    submission: {
      contact: null,
      format: null,
      language: null,
      clarificationDeadline: '2026-10-05',
      proposalValidity: null,
    },
    costEstimate: null,
    evaluation: null,
    positions: [],
    applyChannel: { kind: 'none' as const },
    engagementMonths: 8,
    contractType: 'Lump sum',
    eligibility: {
      openToNonMemberCountries: null,
      personnelCountries: null,
      nationalCountries: [],
    },
    terms: null,
  };
  const opportunity = {
    kind: 'current' as const,
    sectorLabels: ['Energy'],
    sectors: ['energy' as const],
    budgetType: 'estimated' as const,
    details,
  };

  it('writes kind, sectors, budget type and the structured facts', () => {
    const row = created(sourceNotice({ opportunity }));
    expect(row.insert).toMatchObject({
      opportunityKind: 'current',
      sectors: ['energy'],
      sectorLabels: ['Energy'],
      budgetType: 'estimated',
      opportunity: { engagementMonths: 8, contractType: 'Lump sum' },
    });
  });

  it('drops facts that fail the contract rather than store them half-valid', () => {
    const invalid = { ...opportunity, details: { ...details, engagementMonths: -1 } };
    expect(created(sourceNotice({ opportunity: invalid })).insert.opportunity).toBeNull();
  });
});
