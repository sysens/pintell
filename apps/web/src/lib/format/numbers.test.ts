import { describe, expect, it } from 'vitest';

import { formatMoney, formatNumber } from './numbers';

describe('formatNumber', () => {
  it('groups digits the same way in every runtime, whatever its ICU data', () => {
    expect(formatNumber(1_234_567, 'uz')).toBe('1 234 567');
    expect(formatNumber(1_234_567, 'ru')).toBe('1 234 567');
    expect(formatNumber(1_234_567, 'en')).toBe('1,234,567');
    expect(formatNumber(-5286.4, 'uz')).toBe('-5 286');
  });

  it('prefixes money with its currency code', () => {
    expect(formatMoney({ amount: 35_000, currency: 'USD' }, 'uz')).toBe('USD 35 000');
  });
});
