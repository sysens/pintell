import type { VendorCapability } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  EMPTY_CAPABILITY,
  ROAD_TENDER,
  STRONG_CAPABILITY,
  contract,
} from './__fixtures__/inputs.js';
import { scoreExperience } from './experience.js';
import type { MatchTender } from './types.js';

const AS_OF = new Date('2026-09-24T00:00:00Z');
const withContracts = (...records: VendorCapability['collections'][string]): VendorCapability => ({
  scalars: {},
  collections: { contracts: records },
});

describe('scoreExperience', () => {
  it('is unknown, and says what to supply, when nothing is declared', () => {
    expect(scoreExperience(ROAD_TENDER, EMPTY_CAPABILITY)).toEqual({
      score: null,
      reasons: [
        { code: 'experience_unknown', params: { missing: 'contracts' } },
        { code: 'experience_unknown', params: { missing: 'general_experience_years' } },
      ],
    });
  });

  it('meets both targets for the strong contractor', () => {
    expect(scoreExperience(ROAD_TENDER, STRONG_CAPABILITY, AS_OF)).toEqual({
      score: 100,
      reasons: [
        { code: 'experience_contracts_met', params: { count: 2, target: 2 } },
        { code: 'experience_years_met', params: { years: 10, target: 5 } },
      ],
    });
  });

  it('treats a collection declared empty as a genuine zero', () => {
    const declaredEmpty: VendorCapability = {
      scalars: { general_experience_years: 10 },
      collections: { contracts: [] },
    };
    const result = scoreExperience(ROAD_TENDER, declaredEmpty);
    expect(result.score).toBe(30);
    expect(result.reasons[0]).toEqual({
      code: 'experience_contracts_short',
      params: { count: 0, target: 2 },
    });
  });

  it('reads free-text contract descriptions with the notice classifier', () => {
    const result = scoreExperience(
      ROAD_TENDER,
      withContracts(
        contract({ description: 'Construction of a school building in Namangan' }),
        contract({ description: 'Supply of office furniture' }),
      ),
    );
    expect(result.score).toBe(50);
    expect(result.reasons[0]).toEqual({
      code: 'experience_contracts_short',
      params: { count: 1, target: 2 },
    });
  });

  it('takes a vocabulary sector at its word', () => {
    const result = scoreExperience(
      ROAD_TENDER,
      withContracts(contract({ sector: 'Construction', description: 'Lot 4' })),
    );
    expect(result.reasons[0]).toMatchObject({ params: { count: 1 } });
  });

  it('does not count a contract declared unsuccessful', () => {
    const result = scoreExperience(
      ROAD_TENDER,
      withContracts(contract({ sector: 'construction', successfully_completed: false })),
    );
    expect(result.reasons[0]).toMatchObject({ params: { count: 0 } });
  });

  it('drops contracts older than the recency window only when a date is given', () => {
    const old = withContracts(
      contract({ sector: 'construction', completed_year: 2010 }),
      contract({ sector: 'construction' }),
    );
    expect(scoreExperience(ROAD_TENDER, old, AS_OF).reasons[0]).toMatchObject({
      params: { count: 1 },
    });
    expect(scoreExperience(ROAD_TENDER, old).reasons[0]).toMatchObject({ params: { count: 2 } });
  });

  it('requires the consulting trade to agree, but not when the contract trade is unplaceable', () => {
    const auditTender: MatchTender = {
      ...ROAD_TENDER,
      category: 'consulting',
      subcategory: 'audit',
    };
    const result = scoreExperience(
      auditTender,
      withContracts(
        contract({ sector: 'audit', description: 'External audit of project accounts' }),
        contract({
          description: 'Consultancy services for construction supervision of the ring road',
        }),
        contract({ description: 'Consulting services for the ministry' }),
      ),
    );
    expect(result.reasons[0]).toEqual({
      code: 'experience_contracts_met',
      params: { count: 2, target: 2 },
    });
  });

  it('scores on years alone when contracts are undeclared, and says so', () => {
    const years: VendorCapability = { scalars: { general_experience_years: 2 }, collections: {} };
    expect(scoreExperience(ROAD_TENDER, years)).toEqual({
      score: 40,
      reasons: [
        { code: 'experience_unknown', params: { missing: 'contracts' } },
        { code: 'experience_years_short', params: { years: 2, target: 5 } },
      ],
    });
  });

  it('cannot judge similarity for an unclassified tender', () => {
    const result = scoreExperience({ ...ROAD_TENDER, category: 'unknown' }, STRONG_CAPABILITY);
    expect(result.reasons[0]).toEqual({
      code: 'experience_unknown',
      params: { missing: 'tender_category' },
    });
    expect(result.score).toBe(100);
  });

  it('ignores a years value that is not a number', () => {
    const text: VendorCapability = {
      scalars: { general_experience_years: 'ten' },
      collections: {},
    };
    expect(scoreExperience(ROAD_TENDER, text).score).toBeNull();
  });
});
