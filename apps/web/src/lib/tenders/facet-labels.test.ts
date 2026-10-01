import { describe, expect, it } from 'vitest';

import { facetLabelers } from './facet-labels';

describe('facetLabelers', () => {
  it('names the focus country group in every language, never by its key', () => {
    expect(facetLabelers('en').countryGroup('cis_plus', null)).toBe('CIS and Afghanistan');
    expect(facetLabelers('ru').countryGroup('cis_plus', null)).toBe('СНГ и Афганистан');
    expect(facetLabelers('uz').countryGroup('cis_plus', null)).toBe('MDH va Afgʻoniston');
  });

  it('names sectors by the Pintell sector labels', () => {
    expect(facetLabelers('en').sector('water_urban', null)).toBe('Water and urban services');
  });
});
