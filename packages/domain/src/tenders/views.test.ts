import { describe, expect, it } from 'vitest';

import { resolveTenderFilters } from './filter-geography.js';
import { tenderListSort, withTenderView } from './views.js';

describe('tender list views', () => {
  it('lists what is coming for forecasting, newest first', () => {
    expect(withTenderView({ view: 'forecasting', country: ['Uzbekistan'] })).toEqual({
      kind: ['upcoming', 'potential'],
      country: ['Uzbekistan'],
    });
    expect(tenderListSort(undefined, 'forecasting')).toBe('published');
  });

  it('lists open calls for individuals on the job board, soonest deadline first', () => {
    expect(resolveTenderFilters({ view: 'job_board' })).toMatchObject({
      kind: ['current'],
      audience: 'individual',
      stage: ['open'],
    });
    expect(tenderListSort(undefined, 'job_board')).toBe('deadline');
  });

  it('lets an explicit filter or order override the view', () => {
    expect(withTenderView({ view: 'forecasting', kind: ['potential'] }).kind).toEqual([
      'potential',
    ]);
    expect(tenderListSort('value', 'job_board')).toBe('value');
    expect(tenderListSort(undefined, undefined)).toBeUndefined();
  });
});
