import { describe, expect, it } from 'vitest';

import {
  fixedByMode,
  locationValues,
  picksFromQuery,
  regionValue,
  withLocations,
} from './advanced-picks';
import { BUDGET_TOP, budgetToStops, stopsToBudget } from './budget-scale';
import { EMPTY_TENDER_QUERY } from './filters';

const picks = picksFromQuery({
  ...EMPTY_TENDER_QUERY,
  countryGroup: 'cis_plus',
  country: ['Uzbekistan'],
});

describe('the Locations field', () => {
  it('lists the region first, then the countries', () => {
    expect(locationValues(picks)).toEqual([regionValue('cis_plus'), 'Uzbekistan']);
  });

  it('keeps one region: ticking another replaces it', () => {
    const next = withLocations(picks, [
      regionValue('cis_plus'),
      regionValue('south_asia'),
      'Uzbekistan',
      'Tajikistan',
    ]);
    expect(next).toMatchObject({
      countryGroup: 'south_asia',
      country: ['Uzbekistan', 'Tajikistan'],
    });
  });

  it('clears the region when it is unticked', () => {
    expect(withLocations(picks, ['Uzbekistan']).countryGroup).toBeUndefined();
  });
});

describe('fixedByMode', () => {
  // There is no focus region any more (2026-12-04): the list the page opens in fixes nothing.
  it('hides only what the job board decides itself', () => {
    expect(fixedByMode(EMPTY_TENDER_QUERY).size).toBe(0);
    expect([...fixedByMode({ ...EMPTY_TENDER_QUERY, focus: false, view: 'job_board' })]).toEqual([
      'status',
      'eligibility',
    ]);
    expect(fixedByMode({ ...EMPTY_TENDER_QUERY, focus: false }).size).toBe(0);
    expect(fixedByMode({ ...EMPTY_TENDER_QUERY, focus: false, view: 'forecasting' }).size).toBe(0);
  });
});

describe('the budget scale', () => {
  it('leaves both ends open at the slider ends', () => {
    expect(budgetToStops(undefined, undefined)).toEqual([0, BUDGET_TOP]);
    expect(stopsToBudget(0, BUDGET_TOP)).toEqual({ budgetMin: undefined, budgetMax: undefined });
  });

  it('steps finely through small budgets', () => {
    expect(stopsToBudget(1, 3)).toEqual({ budgetMin: 10_000, budgetMax: 50_000 });
    expect(budgetToStops(10_000, 50_000)).toEqual([1, 3]);
  });

  it('widens an amount between stops instead of narrowing the range', () => {
    const [low, high] = budgetToStops(60_000, 120_000);
    expect(stopsToBudget(low, high)).toEqual({ budgetMin: 50_000, budgetMax: 150_000 });
    expect(budgetToStops(undefined, 90_000_000)).toEqual([0, BUDGET_TOP]);
  });
});
