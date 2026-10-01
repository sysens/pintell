import type { VendorCapability } from '@pintell/contracts';

import { asMoney, convertMoney } from './money.js';
import type { DimensionOutcome, FxRates, MatchTender } from './types.js';
import { TURNOVER_MULTIPLE_TARGET } from './weights.js';

/**
 * Financial fit: declared average annual turnover against the estimated
 * contract value, in the tender's currency.
 *
 * Without a rate between the two currencies the dimension is not scored — it
 * reports `financial_currency_mismatch` and drops out of the weighted mean.
 * Scoring it 0 would say the vendor is too small when nothing was measured.
 */
export function scoreFinancial(
  tender: MatchTender,
  capability: VendorCapability,
  fx?: FxRates | null,
): DimensionOutcome {
  const estimate = tender.estimatedValue;
  if (estimate === null || !Number.isFinite(estimate.amount) || estimate.amount <= 0) {
    return {
      score: null,
      reasons: [{ code: 'financial_unknown', params: { missing: 'estimated_value' } }],
    };
  }
  const declared = capability.scalars.annual_turnover_avg;
  const turnover = asMoney(declared);
  if (turnover === null) {
    // A bare number has no currency; comparing it would be the legacy bug.
    const problem = declared === undefined || declared === null ? 'missing' : 'invalid';
    return {
      score: null,
      reasons: [{ code: 'financial_unknown', params: { [problem]: 'annual_turnover_avg' } }],
    };
  }
  const converted = convertMoney(turnover, estimate.currency, fx);
  if (converted === null) {
    return {
      score: null,
      reasons: [
        {
          code: 'financial_currency_mismatch',
          params: { from: turnover.currency.toUpperCase(), to: estimate.currency.toUpperCase() },
        },
      ],
    };
  }
  const ratio = Math.max(0, converted) / estimate.amount;
  const score = Math.round(Math.min(1, ratio / TURNOVER_MULTIPLE_TARGET) * 100);
  return {
    score,
    reasons: [
      {
        code:
          ratio >= TURNOVER_MULTIPLE_TARGET ? 'financial_turnover_met' : 'financial_turnover_short',
        params: { ratio: Math.round(ratio * 100) / 100, target: TURNOVER_MULTIPLE_TARGET },
      },
    ],
  };
}
