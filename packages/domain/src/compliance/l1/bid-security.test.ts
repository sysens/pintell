import { PROFILE_SCALAR_FIELDS } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { rates, requirement, solo } from '../__fixtures__/bids.js';
import { evaluateRequirement } from '../requirement.js';
import { extractL1 } from './extract.js';

const NOTICE =
  '<p>All Bids must be accompanied by a Bid Security of USD 280,000.00 (Two hundred and eighty thousand United States Dollars).</p>';

function draft() {
  const [found] = extractL1(NOTICE);
  if (found === undefined) {
    throw new Error('the bid security sentence was not read');
  }
  return found;
}

describe('the bid security rule against the vendor profile', () => {
  it('names a scalar the profile editor offers, as money', () => {
    const { expression } = draft();
    expect(expression.kind).toBe('scalar');
    const key = expression.kind === 'scalar' ? expression.key : '';
    expect(PROFILE_SCALAR_FIELDS.find((field) => field.key === key)?.kind).toBe('money');
  });

  it('is settled by the declared amount, both ways', () => {
    const { expression } = draft();
    const criterion = requirement(expression, { key: 'bid_security', isMandatory: false });
    const enough = solo({ bid_security: { amount: 300_000, currency: 'USD' } });
    const short = solo({ bid_security: { amount: 100_000, currency: 'USD' } });
    expect(evaluateRequirement(criterion, enough).verdict).toBe('satisfied');
    expect(evaluateRequirement(criterion, short).verdict).toBe('failed');
  });

  it('stays unknown without a declaration or without an exchange rate', () => {
    const { expression } = draft();
    const criterion = requirement(expression, { key: 'bid_security', isMandatory: false });
    expect(evaluateRequirement(criterion, solo()).verdict).toBe('unknown');
    const inEuro = solo({ bid_security: { amount: 300_000, currency: 'EUR' } });
    const result = evaluateRequirement(criterion, inEuro);
    expect(result).toMatchObject({ verdict: 'unknown', unknownReason: 'currency_mismatch' });
    const converted = evaluateRequirement(criterion, inEuro, { fx: rates({ 'EUR>USD': 1.1 }) });
    expect(converted.verdict).toBe('satisfied');
  });
});
