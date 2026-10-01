import type { VendorCapability } from '@pintell/contracts';

import { canonicalCountry } from '../tenders/regions.js';
import type { DimensionOutcome, MatchOrganization, MatchTender } from './types.js';
import { GEOGRAPHY_SCORES } from './weights.js';

/**
 * Neighbourhoods for the "same region" step, in the publishers' spellings. A
 * country may sit in two (Afghanistan borders Central and South Asia). A
 * country in none never earns the region score — only the country itself does.
 */
export const MATCH_REGIONS: Readonly<Record<string, readonly string[]>> = {
  central_asia: [
    'Kazakhstan',
    'Kyrgyz Republic',
    'Tajikistan',
    'Turkmenistan',
    'Uzbekistan',
    'Afghanistan',
  ],
  south_caucasus: ['Armenia', 'Azerbaijan', 'Georgia'],
  eastern_europe: ['Belarus', 'Moldova', 'Ukraine', 'Russian Federation'],
  western_balkans: [
    'Albania',
    'Bosnia and Herzegovina',
    'Kosovo',
    'Montenegro',
    'North Macedonia',
    'Serbia',
  ],
  south_asia: [
    'Afghanistan',
    'Bangladesh',
    'Bhutan',
    'India',
    'Maldives',
    'Nepal',
    'Pakistan',
    'Sri Lanka',
  ],
};

const key = (country: string): string => canonicalCountry(country).toLowerCase();

function regionsOf(country: string): string[] {
  const wanted = key(country);
  return Object.entries(MATCH_REGIONS)
    .filter(([, members]) => members.some((member) => key(member) === wanted))
    .map(([region]) => region);
}

function contractCountries(capability: VendorCapability): string[] {
  return (capability.collections.contracts ?? [])
    .map((record) => record.country)
    .filter((value): value is string => typeof value === 'string' && value.trim() !== '');
}

/**
 * Geography fit: registered in a tender country, then worked there, then
 * present in the same region, else no presence nearby. A notice with no
 * country or a vendor that declared none is unknown, not absent.
 */
export function scoreGeography(
  tender: MatchTender,
  organization: MatchOrganization,
  capability: VendorCapability,
): DimensionOutcome {
  const targets = tender.countries.filter((country) => country.trim() !== '');
  if (targets.length === 0) {
    return {
      score: null,
      reasons: [{ code: 'geography_unknown', params: { missing: 'tender_countries' } }],
    };
  }
  const registered = organization.countries.filter((country) => country.trim() !== '');
  const worked = contractCountries(capability);
  if (registered.length === 0 && worked.length === 0) {
    return {
      score: null,
      reasons: [{ code: 'geography_unknown', params: { missing: 'organization_countries' } }],
    };
  }

  const registeredKeys = new Set(registered.map(key));
  const home = targets.find((country) => registeredKeys.has(key(country)));
  if (home !== undefined) {
    return {
      score: GEOGRAPHY_SCORES.registered,
      reasons: [
        {
          code: 'geography_country_match',
          params: { country: canonicalCountry(home), basis: 'registered' },
        },
      ],
    };
  }
  const workedKeys = new Set(worked.map(key));
  const past = targets.find((country) => workedKeys.has(key(country)));
  if (past !== undefined) {
    return {
      score: GEOGRAPHY_SCORES.worked,
      reasons: [
        {
          code: 'geography_country_match',
          params: { country: canonicalCountry(past), basis: 'contracts' },
        },
      ],
    };
  }
  const presentRegions = new Set([...registered, ...worked].flatMap(regionsOf));
  const shared = targets.flatMap(regionsOf).find((region) => presentRegions.has(region));
  if (shared !== undefined) {
    return {
      score: GEOGRAPHY_SCORES.region,
      reasons: [{ code: 'geography_region_match', params: { region: shared } }],
    };
  }
  return {
    score: GEOGRAPHY_SCORES.none,
    reasons: [
      { code: 'geography_no_presence', params: { country: canonicalCountry(targets[0] ?? '') } },
    ],
  };
}
