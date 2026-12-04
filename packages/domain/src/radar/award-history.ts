import type { RadarFinding, RadarFindingKind, RadarResult } from '@pintell/contracts';

import { distinctAwards } from './award-link.js';
import { priceAboveEstimate, priceAboveEvaluated } from './award-prices.js';
import { directSelection, lowestBidNotAwarded, singleBid } from './award-radars.js';
import type { RadarInput } from './inputs.js';
import { bySeverity, clear, notApplicable, notChecked, signal } from './types.js';

/**
 * The findings that count against the buyer's record. A tax-like uplift, a
 * UN agency selected directly and a single bid on a small contract are left
 * out: they are routine; so is a signed price printed as a whole multiple of
 * the evaluated one, which reads as a recording error.
 */
const COUNTED: ReadonlySet<RadarFindingKind> = new Set([
  'price_above_evaluated',
  'lowest_bid_not_awarded',
  'price_above_estimate',
  'direct_selection_large',
  'single_bid',
]);
const SHOWN = 10;

/**
 * Award anomalies across the buyer's past contracts: each award's own radars
 * (signed above evaluated, lower bid not awarded, above the estimate, large
 * direct selection, a single bid on a contract over US$ 1m), the worst
 * shown, each naming its award. TenderRadar showed these per project.
 */
export function awardAnomalies(input: RadarInput): RadarResult {
  const code = 'award_anomalies';
  if (input.project === null) {
    return notApplicable(code, 'no_project');
  }
  const awards = distinctAwards(input.projectAwards);
  if (awards.length === 0) {
    return notChecked(code, 'too_few_awards', { awards: 0 });
  }
  const findings: RadarFinding[] = awards.flatMap((award) => {
    const own = { ...input, notice: award.notice, ownAward: award };
    const results = [
      singleBid(award, input),
      lowestBidNotAwarded(award),
      priceAboveEvaluated(award, input),
      priceAboveEstimate(award, own),
      directSelection(award, input),
    ];
    return results
      .flatMap((result) => result.findings)
      .filter(
        (item) =>
          COUNTED.has(item.kind) && (item.kind !== 'single_bid' || item.severity === 'medium'),
      )
      .map((item) => ({
        ...item,
        facts: { ...item.facts, notice: award.notice.id, title: award.notice.title },
      }));
  });
  const checked = {
    awards: awards.length,
    flagged: new Set(findings.map((item) => item.facts.notice)).size,
  };
  if (findings.length === 0) {
    return clear(code, checked);
  }
  return signal(code, [...findings].sort(bySeverity).slice(0, SHOWN), checked);
}
