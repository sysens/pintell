import { describe, expect, it } from 'vitest';

import { CONTRACTOR, ROAD_TENDER } from './__fixtures__/inputs.js';
import { calibrateSimilarity, scoreSector } from './sector.js';
import type { MatchOrganization, MatchTender } from './types.js';

const AUDIT_TENDER: MatchTender = {
  ...ROAD_TENDER,
  category: 'consulting',
  subcategory: 'audit',
  audience: 'firm',
};
const AUDIT_FIRM: MatchOrganization = {
  sectors: ['consulting'],
  subcategories: ['audit'],
  countries: ['Uzbekistan'],
  kind: 'firm',
};

describe('scoreSector', () => {
  it('scores the same direction in full', () => {
    expect(scoreSector(ROAD_TENDER, CONTRACTOR)).toEqual({
      score: 100,
      reasons: [{ code: 'sector_match', params: { category: 'construction' } }],
    });
  });

  it('requires the consulting trade to agree when both are known', () => {
    expect(scoreSector(AUDIT_TENDER, AUDIT_FIRM).score).toBe(100);
    const engineering = { ...AUDIT_FIRM, subcategories: ['engineering'] } as const;
    expect(scoreSector(AUDIT_TENDER, engineering)).toEqual({
      score: 30,
      reasons: [
        {
          code: 'sector_related',
          params: { category: 'consulting', subcategory: 'audit', basis: 'other_trade' },
        },
      ],
    });
  });

  it('does not penalise a firm that declared no trades, or a tender the rules could not place', () => {
    expect(scoreSector(AUDIT_TENDER, { ...AUDIT_FIRM, subcategories: [] }).score).toBe(100);
    expect(
      scoreSector(
        { ...AUDIT_TENDER, subcategory: 'other' },
        { ...AUDIT_FIRM, subcategories: ['engineering'] },
      ).score,
    ).toBe(100);
  });

  it('scores an adjacent direction as related', () => {
    const supplier: MatchOrganization = { ...CONTRACTOR, sectors: ['supply'] };
    expect(scoreSector(ROAD_TENDER, supplier)).toEqual({
      score: 50,
      reasons: [{ code: 'sector_related', params: { category: 'construction', via: 'supply' } }],
    });
  });

  it('relates IT to IT advisory in both directions', () => {
    const advisory: MatchOrganization = { ...AUDIT_FIRM, subcategories: ['it_advisory'] };
    expect(scoreSector({ ...ROAD_TENDER, category: 'it' }, advisory).score).toBe(50);
    const itVendor: MatchOrganization = { ...CONTRACTOR, sectors: ['it'], kind: 'firm' };
    expect(
      scoreSector({ ...AUDIT_TENDER, subcategory: 'it_advisory' }, itVendor).reasons[0],
    ).toEqual({
      code: 'sector_related',
      params: { category: 'consulting', via: 'it' },
    });
  });

  it('scores another trade as a mismatch', () => {
    expect(scoreSector(ROAD_TENDER, { ...CONTRACTOR, sectors: ['services'] })).toEqual({
      score: 0,
      reasons: [{ code: 'sector_mismatch', params: { category: 'construction' } }],
    });
  });

  it('reports what is missing instead of scoring zero', () => {
    expect(scoreSector({ ...ROAD_TENDER, category: 'unknown' }, CONTRACTOR)).toEqual({
      score: null,
      reasons: [{ code: 'sector_unknown', params: { missing: 'tender_category' } }],
    });
    expect(scoreSector(ROAD_TENDER, { ...CONTRACTOR, sectors: [] })).toEqual({
      score: null,
      reasons: [{ code: 'sector_unknown', params: { missing: 'organization_sectors' } }],
    });
  });

  it('lets the embedding decide alone when the directions are unknown', () => {
    const result = scoreSector({ ...ROAD_TENDER, category: 'other' }, CONTRACTOR, 0.8);
    expect(result.score).toBe(86);
    expect(result.reasons).toEqual([
      { code: 'sector_unknown', params: { missing: 'tender_category' } },
      { code: 'sector_related', params: { basis: 'semantic', similarity: 86 } },
    ]);
    expect(
      scoreSector({ ...ROAD_TENDER, category: 'other' }, CONTRACTOR, 0.55).reasons[1]?.code,
    ).toBe('sector_mismatch');
  });

  it('blends the embedding into a known direction at its share', () => {
    const result = scoreSector(ROAD_TENDER, CONTRACTOR, 0.5);
    expect(result.score).toBe(70);
    expect(result.reasons).toEqual([
      { code: 'sector_match', params: { category: 'construction', similarity: 0 } },
    ]);
  });

  describe('audience gate', () => {
    it('keeps a firm off an individual-consultant selection', () => {
      const result = scoreSector({ ...AUDIT_TENDER, audience: 'individual' }, AUDIT_FIRM);
      expect(result).toEqual({
        score: 0,
        reasons: [
          { code: 'sector_mismatch', params: { basis: 'audience', audience: 'individual' } },
        ],
        gate: 'audience_mismatch',
      });
    });

    it('keeps a person working alone off a firm selection', () => {
      expect(scoreSector(AUDIT_TENDER, { ...AUDIT_FIRM, kind: 'individual' }).gate).toBe(
        'audience_mismatch',
      );
    });

    it('lets an individual answer an individual selection, and ignores audience outside consulting', () => {
      const individual = { ...AUDIT_FIRM, kind: 'individual' } as const;
      expect(
        scoreSector({ ...AUDIT_TENDER, audience: 'individual' }, individual).gate,
      ).toBeUndefined();
      expect(
        scoreSector({ ...ROAD_TENDER, audience: 'individual' }, CONTRACTOR).gate,
      ).toBeUndefined();
    });
  });
});

describe('calibrateSimilarity', () => {
  it('maps the calibrated band linearly onto 0..100', () => {
    expect(calibrateSimilarity(0.4)).toBe(0);
    expect(calibrateSimilarity(0.675)).toBe(50);
    expect(calibrateSimilarity(0.95)).toBe(100);
  });

  it('treats absent or invalid similarity as unknown', () => {
    expect(calibrateSimilarity(null)).toBeNull();
    expect(calibrateSimilarity(undefined)).toBeNull();
    expect(calibrateSimilarity(Number.NaN)).toBeNull();
  });

  it('clamps values outside 0..1', () => {
    expect(calibrateSimilarity(-3)).toBe(0);
    expect(calibrateSimilarity(7)).toBe(100);
  });
});
