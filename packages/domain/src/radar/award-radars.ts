import type { RadarEvidence, RadarFinding, RadarResult, RadarSeverity } from '@pintell/contracts';

import {
  awardDay,
  awardUsd,
  bidKey,
  distinctBids,
  onePrice,
  plausible,
  printedPrices,
  winners,
} from './award-link.js';
import { window } from './deadline-text.js';
import { evidence } from './evidence.js';
import { currencyCode } from './fx.js';
import type { RadarAward, RadarInput } from './inputs.js';
import { isCompetitive, isLowestPriceWins, methodKind } from './methods.js';
import { clear, finding, notApplicable, notChecked, signal } from './types.js';

/** The award notice's text around `needle` (a firm name, a price label), verbatim. */
export function awardQuote(award: RadarAward, needles: readonly (string | null)[]): RadarEvidence {
  const text = award.notice.bodyText.replace(/\s+/g, ' ');
  const lower = text.toLowerCase();
  const found = needles
    .flatMap((needle) =>
      needle === null || needle === '' ? [] : [lower.indexOf(needle.toLowerCase())],
    )
    .filter((index) => index >= 0);
  const at = found.length === 0 ? -1 : Math.min(...found);
  const quote = at < 0 ? text.slice(0, 400) : window(text, at - 160, at + 420);
  return evidence('award_text', quote, {
    highlights: needles,
    noticeId: award.notice.id,
    url: award.notice.url,
    locator: award.notice.id,
  });
}

function usdSeverity(usd: number | null, high: number, medium: number): RadarSeverity {
  if (usd === null) {
    return 'low';
  }
  return usd >= high ? 'medium' : usd >= medium ? 'low' : 'info';
}

/**
 * One bid in a competitive method. The award notice must name every bidder
 * (Regulations 5.94 c.–d.), so a lone name means one bid or an incomplete
 * notice. One bid can still be valid (5.60), and a third of the Bank's
 * competitive awards in the region list only the winner, so the size of the
 * contract sets the severity.
 */
export function singleBid(award: RadarAward, input: RadarInput): RadarResult {
  const code = 'single_bid';
  const kind = methodKind(award.notice.methodCode);
  if (!isCompetitive(kind)) {
    return notApplicable(code, 'non_competitive_method', { method: award.notice.methodCode });
  }
  const bids = distinctBids(award.bidders);
  if (bids.length !== 1) {
    return bids.length === 0
      ? notChecked(code, 'too_few_bidders')
      : clear(code, { bids: bids.length });
  }
  const usd = awardUsd(award, input);
  const winner = bids[0]?.name ?? null;
  const facts = {
    method: award.notice.methodCode,
    winner,
    usd: usd === null ? null : Math.round(usd),
  };
  return signal(code, [
    finding('single_bid', usdSeverity(usd, 1_000_000, 100_000), 'verified', facts, [
      awardQuote(award, [winner]),
    ]),
  ]);
}

const RATED = /\b(?:technical|combined)(?:\s+score)?\s*:\s*\|?\s*\d/iu;

/**
 * A lower evaluated bid that did not win, in a method won on lowest evaluated
 * cost (5.70). Usually the lower bidder failed post-qualification; often at
 * one buyer it is a question to ask.
 */
export function lowestBidNotAwarded(award: RadarAward): RadarResult {
  const code = 'lowest_bid_not_awarded';
  // Since September 2023 international competition must use Rated Criteria: the best-scored
  // bid wins, and the notice prints the scores. Lowest-cost rules apply only without them.
  if (!isLowestPriceWins(award.notice.methodCode) || RATED.test(award.notice.bodyText)) {
    return notApplicable(code, 'not_price_based', { method: award.notice.methodCode });
  }
  const winner = winners(award)[0];
  const printedEvaluated = printedPrices(award).evaluated;
  if (printedEvaluated === 'several') {
    return notChecked(code, 'inconsistent_prices');
  }
  const printedPrice = onePrice(printedEvaluated);
  if (printedEvaluated !== null && printedPrice === null) {
    // Evaluated in several currencies: the rivals' prices are each in one.
    return notChecked(code, 'currency_mismatch');
  }
  const price = printedPrice?.amount ?? award.evaluatedPrice ?? winner?.price ?? null;
  const priceCurrency = printedPrice?.currency ?? award.currency;
  if (winner === undefined || price === null || priceCurrency === null) {
    return notChecked(code, 'no_prices');
  }
  if (
    award.contractPrice !== null &&
    !plausible(price, award.contractPrice) &&
    printedPrice === null
  ) {
    return notChecked(code, 'inconsistent_prices');
  }
  const currency = currencyCode(priceCurrency, awardDay(award));
  // A firm the notice also lists as rejected lost for that reason (OP00019668 lists LaserIDENT in both).
  const rejected = new Set(
    award.bidders
      .filter((bidder) => bidder.role === 'rejected')
      .map((bidder) => bidKey(bidder.name)),
  );
  const standing = award.bidders.filter(
    (bidder) => bidder.role === 'evaluated' && !rejected.has(bidKey(bidder.name)),
  );
  const comparable = standing.filter(
    (bidder) =>
      bidder.price !== null &&
      currencyCode(bidder.currency ?? currency, awardDay(award)) === currency,
  );
  if (comparable.length === 0) {
    return standing.length > 0
      ? notChecked(code, 'currency_mismatch')
      : clear(code, { evaluated: 0 });
  }
  const lower = comparable.filter((bidder) => (bidder.price ?? Infinity) < price * 0.995);
  if (lower.length === 0) {
    return clear(code, { evaluated: comparable.length });
  }
  const lowest = lower.reduce((best, bidder) =>
    (bidder.price ?? 0) < (best.price ?? 0) ? bidder : best,
  );
  // A winner's price several times a rival's is a typing error (OP00269829), not a lost bid.
  if (!plausible(price, lowest.price ?? price)) {
    return notChecked(code, 'inconsistent_prices', {
      winnerPrice: price,
      lowestPrice: lowest.price,
    });
  }
  const gap = price / (lowest.price ?? price) - 1;
  const facts = {
    winner: winner.name,
    winnerPrice: price,
    lowest: lowest.name,
    lowestPrice: lowest.price,
    currency,
    gap: Math.round(gap * 1000) / 1000,
  };
  return signal(code, [
    finding('lowest_bid_not_awarded', gap >= 0.2 ? 'medium' : 'low', 'verified', facts, [
      awardQuote(award, [lowest.name, winner.name]),
    ]),
  ]);
}

/**
 * Most bids rejected, in methods judged on price: four or more bids and
 * three in five rejected. Consulting methods are left out: a proposal below
 * the minimum technical score is rejected by design.
 */
export function massRejection(award: RadarAward): RadarResult {
  const code = 'mass_rejection';
  if (methodKind(award.notice.methodCode) !== 'price_competition') {
    return notApplicable(code, 'not_price_based', { method: award.notice.methodCode });
  }
  const bids = distinctBids(award.bidders);
  const rejected = bids.filter((bidder) => bidder.role === 'rejected');
  const facts = { bids: bids.length, rejected: rejected.length };
  if (bids.length < 4) {
    return clear(code, facts);
  }
  const share = rejected.length / bids.length;
  if (share < 0.6) {
    return clear(code, facts);
  }
  const reasons = [
    ...new Set(
      rejected.flatMap((bidder) =>
        bidder.rejectionReason === null ? [] : [bidder.rejectionReason],
      ),
    ),
  ];
  const result: RadarFinding = finding(
    'mass_rejection',
    share >= 0.8 ? 'medium' : 'low',
    'verified',
    { ...facts, share: Math.round(share * 100) / 100, reasons: reasons.slice(0, 5).join('; ') },
    [awardQuote(award, ['Rejected Bidder', 'Rejected Firm', ...reasons.slice(0, 2)])],
  );
  return signal(code, [result]);
}

const UN_AGENCY =
  /\b(?:UNICEF|UNDP|UNOPS|UNFPA|UNESCO|UNIDO|UNEP|UN-?HABITAT|WHO|FAO|WFP|ILO|IOM|ITU|ICAO|UNHCR|UN WOMEN|UNITED NATIONS)\b/iu;

/**
 * Direct selection worth more than US$ 100,000. Allowed with a justification
 * (6.8–6.9, 7.13–7.14); a UN agency selected directly is a standard case.
 */
export function directSelection(award: RadarAward, input: RadarInput): RadarResult {
  const code = 'direct_selection';
  const kind = methodKind(award.notice.methodCode);
  if (kind !== 'direct' && kind !== 'un_agency') {
    return notApplicable(code, 'non_competitive_method', { method: award.notice.methodCode });
  }
  const usd = awardUsd(award, input);
  if (usd === null) {
    return notChecked(code, award.currency === null ? 'no_prices' : 'no_fx_rate');
  }
  const winner = winners(award)[0]?.name ?? null;
  const facts = { method: award.notice.methodCode, winner, usd: Math.round(usd) };
  if (usd < 100_000) {
    return clear(code, facts);
  }
  const proof = [awardQuote(award, [winner])];
  if (kind === 'un_agency' || UN_AGENCY.test(winner ?? '')) {
    return signal(code, [finding('direct_selection_un_agency', 'info', 'verified', facts, proof)]);
  }
  return signal(code, [
    finding(
      'direct_selection_large',
      usd >= 1_000_000 ? 'medium' : 'low',
      'verified',
      facts,
      proof,
    ),
  ]);
}
