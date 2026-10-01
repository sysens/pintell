import type { ProfileRecord, VendorCapability } from '@pintell/contracts';

import type { MatchInput, MatchOrganization, MatchTender } from '../types.js';

/** A Tashkent road-works tender, the common case in the focus feed. */
export const ROAD_TENDER: MatchTender = {
  category: 'construction',
  subcategory: null,
  audience: null,
  countries: ['Uzbekistan'],
  estimatedValue: { amount: 2_000_000, currency: 'USD' },
};

export const CONTRACTOR: MatchOrganization = {
  sectors: ['construction'],
  countries: ['Uzbekistan'],
  kind: 'contractor',
};

export function contract(fields: ProfileRecord): ProfileRecord {
  return { successfully_completed: true, ...fields };
}

/** A contractor that meets every target: two similar contracts, ten years, turnover at 3x. */
export const STRONG_CAPABILITY: VendorCapability = {
  scalars: {
    annual_turnover_avg: { amount: 6_000_000, currency: 'USD' },
    general_experience_years: 10,
  },
  collections: {
    contracts: [
      contract({ description: 'Rehabilitation of rural roads, Samarkand region', country: 'Uzbekistan', completed_year: 2023 }),
      contract({ sector: 'construction', description: 'Bridge over the Chirchik', country: 'Kazakhstan', completed_year: 2021 }),
    ],
  },
};

export const EMPTY_CAPABILITY: VendorCapability = { scalars: {}, collections: {} };

export function input(overrides: Partial<MatchInput> = {}): MatchInput {
  return {
    tender: ROAD_TENDER,
    organization: CONTRACTOR,
    capability: STRONG_CAPABILITY,
    assessment: null,
    ...overrides,
  };
}
