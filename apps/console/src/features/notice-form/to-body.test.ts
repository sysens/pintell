import type { SaveManualNoticeInput } from '@pintell/api-client';
import { manualNoticeInputSchema, type ManualNoticeRecord } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import type { NoticeDraft } from './draft';
import { emptyDraft, newCostItem, newCriterion, newDocumentLink, newPosition } from './empty-draft';
import { readNumber } from './read-text';
import { draftFromRecord } from './record-draft';
import { prepareDraft } from './to-body';
import { checkDraft } from './validate';

const base = (): NoticeDraft => ({
  ...emptyDraft(),
  title: '  Road rehabilitation in Fergana ',
  country: ' Uzbekistan ',
});

function bodyOf(draft: NoticeDraft): SaveManualNoticeInput {
  const check = checkDraft(draft);
  if (!check.ok) {
    throw new Error(`Expected a valid draft, got ${[...check.problems.keys()].join(', ')}`);
  }
  return check.body;
}

describe('the request body', () => {
  it('trims text, sends null for anything empty and no opportunity when none was filled', () => {
    const body = bodyOf({
      ...base(),
      noticeType: '   ',
      contactName: ' Project Implementation Unit ',
      // Untouched rows are dropped, not reported.
      documentLinks: [newDocumentLink()],
      costItems: [newCostItem()],
      positions: [newPosition()],
      criteria: [newCriterion()],
    });
    expect(body).toMatchObject({
      title: 'Road rehabilitation in Fergana',
      country: 'Uzbekistan',
      countries: [],
      source: 'other',
      funderName: null,
      bankNoticeNumber: null,
      noticeType: null,
      contactName: 'Project Implementation Unit',
      estimatedValue: null,
      currency: null,
      bodyHtml: null,
      opportunity: null,
      documentLinks: [],
    });
    expect(manualNoticeInputSchema.safeParse(body).success).toBe(true);
  });

  it('splits lists by line and reads numbers as typed', () => {
    const body = bodyOf({
      ...base(),
      countries: 'Kazakhstan\n\n Korea, Republic of \nKazakhstan',
      sectors: ['transport', 'energy'],
      sectorLabels: 'Roads\nRural roads',
      estimatedValue: '1,500,000.50',
      currency: 'eur',
      bodyHtml: '<p></p>',
    });
    expect(body.countries).toEqual(['Kazakhstan', 'Korea, Republic of']);
    expect(body.sectors).toEqual(['transport', 'energy']);
    expect(body.sectorLabels).toEqual(['Roads', 'Rural roads']);
    expect(body.estimatedValue).toBe(1_500_000.5);
    expect(body.currency).toBe('EUR');
    expect(body.bodyHtml).toBeNull();
  });

  it('drops values that belong to a choice not made', () => {
    const body = bodyOf({
      ...base(),
      source: 'other',
      bankNoticeNumber: '120545',
      category: 'supply',
      subcategory: 'audit',
      consultingAudience: 'firm',
    });
    expect(body.bankNoticeNumber).toBeNull();
    expect(body.subcategory).toBeNull();
    expect(body.consultingAudience).toBeNull();
  });

  it('builds the opportunity with the contract’s defaults once any of its facts is filled', () => {
    const item = { ...newCostItem(), label: 'Fees', amount: '120000', competitive: 'yes' as const };
    const position = { ...newPosition(), title: 'Team leader', isTeamLeader: true };
    const body = bodyOf({
      ...base(),
      costCurrency: 'usd',
      costItems: [item],
      positions: [position],
      applyKind: 'email',
      applyEmail: 'piu@example.org',
      termsKeywords: 'roads\nmaintenance',
    });
    expect(body.opportunity).toEqual({
      submission: {
        contact: null,
        format: null,
        language: null,
        clarificationDeadline: null,
        proposalValidity: null,
      },
      costEstimate: {
        currency: 'USD',
        items: [{ label: 'Fees', description: null, amount: 120_000, competitive: true }],
        competitiveSubtotal: null,
        nonCompetitiveSubtotal: null,
        total: null,
        budgetType: null,
      },
      evaluation: null,
      positions: [
        {
          title: 'Team leader',
          count: 1,
          personMonths: null,
          inputs: null,
          origin: null,
          isTeamLeader: true,
          placeOfAssignment: null,
          minimumQualifications: null,
        },
      ],
      applyChannel: { kind: 'email', email: 'piu@example.org' },
      engagementMonths: null,
      contractType: null,
      eligibility: {
        openToNonMemberCountries: null,
        personnelCountries: null,
        nationalCountries: [],
      },
      terms: {
        expertise: [],
        keywords: ['roads', 'maintenance'],
        objective: null,
        scope: null,
        outputs: null,
      },
    });
  });

  it('keeps each row’s key beside the candidate row, for placing problems', () => {
    const blank = newDocumentLink();
    const kept = { ...newDocumentLink(), url: 'https://example.org/tor.pdf', kind: 'tor' as const };
    const { candidate, rowKeys } = prepareDraft({ ...base(), documentLinks: [blank, kept] });
    expect(candidate.documentLinks).toEqual([
      { url: 'https://example.org/tor.pdf', kind: 'tor', title: null },
    ]);
    expect(rowKeys.documentLinks).toEqual([kept.key]);
  });
});

describe('readNumber', () => {
  it('reads grouped and decimal amounts and refuses anything else', () => {
    expect(readNumber('')).toEqual({ ok: true, value: null });
    expect(readNumber('1 500 000')).toEqual({ ok: true, value: 1_500_000 });
    expect(readNumber('1500000,5')).toEqual({ ok: true, value: 1_500_000.5 });
    expect(readNumber('-5')).toEqual({ ok: false });
    expect(readNumber('1.2.3')).toEqual({ ok: false });
  });
});

describe('draftFromRecord', () => {
  it('lists only the further countries and round-trips to the same body', () => {
    const draft: NoticeDraft = {
      ...base(),
      countries: 'Kazakhstan',
      source: 'worldbank',
      funderName: '',
      estimatedValue: '250000',
      currency: 'USD',
      criteria: [{ ...newCriterion(), label: 'Approach', part: 'approach', maxPoints: '30' }],
    };
    const body = bodyOf(draft);
    const parsed = manualNoticeInputSchema.parse(body);
    const record: ManualNoticeRecord = {
      id: 'MAN-7Q2K9D4XWE',
      provenance: 'manual',
      bankNoticeNumber: null,
      categorySource: null,
      fields: { ...parsed, countries: ['Uzbekistan', ...parsed.countries] },
      documents: [],
      createdBy: null,
      createdAt: '2026-09-01T00:00:00.000Z',
      updatedAt: '2026-09-01T00:00:00.000Z',
    };
    const again = draftFromRecord(record);
    expect(again.countries).toBe('Kazakhstan');
    expect(bodyOf(again)).toEqual(body);
  });
});
