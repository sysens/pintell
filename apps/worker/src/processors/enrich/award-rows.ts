import type { AwardPriceParts, BidderRole, MoneyPart } from '@pintell/contracts';
import type { awardBidders, contractAwards } from '@pintell/db/schema';
import {
  type AwardBid,
  type AwardDetails,
  companyNameKey,
  isAnonymousAwardee,
  priceOf,
} from '@pintell/domain/tenders';

export type ContractAwardRow = Omit<typeof contractAwards.$inferInsert, 'noticeId'>;
export type AwardBidderRow = Omit<typeof awardBidders.$inferInsert, 'id' | 'noticeId'>;

export interface AwardRows {
  readonly award: ContractAwardRow;
  readonly bidders: readonly AwardBidderRow[];
  /** Bids whose lead is upstream's unnamed individual: counted, never stored as a company. */
  readonly anonymousBids: number;
}

/** numeric(18,2): sixteen integer digits; a longer figure is a parse artefact. */
const AMOUNT = /^-?\d{1,16}(\.\d+)?$/;

function amount(value: string | null): string | null {
  return value !== null && AMOUNT.test(value) ? value : null;
}

type PriceField = keyof AwardPriceParts;

/**
 * One printed price as a single amount in one currency, or why not. A price
 * printed without a code keeps the amount the label introduced, in the
 * currency read before it (the older templates).
 */
function onePrice(
  parts: readonly MoneyPart[],
  amountRead: string | null,
  currencyRead: string | null,
): { readonly amount: string; readonly currency: string | null } | 'several' | null {
  if (parts.length === 0) {
    const flat = amount(amountRead);
    return flat === null ? null : { amount: flat, currency: currencyRead };
  }
  const price = priceOf(parts);
  const only = price?.length === 1 ? price[0] : undefined;
  return only === undefined ? 'several' : { amount: only.amount, currency: only.currency };
}

/**
 * The one price a bidder row carries, most final first: what the contract was
 * signed at, what the evaluation made of the bid, what was read out at opening.
 * A price in several currencies, or one field listing several bids' prices,
 * is not one price and is passed over; its parts stay in `priceParts`. The
 * currency is that price's own: the bid's first printed currency filed a
 * contract signed in UZS 5,330,000,000 as US dollars (OP00353889).
 */
function bidPrice(
  bid: AwardBid,
  role: BidderRole,
): { readonly price: string | null; readonly currency: string | null } {
  const order: PriceField[] =
    role === 'awarded'
      ? ['contractPrice', 'evaluatedPrice', 'bidPriceOpening']
      : ['evaluatedPrice', 'bidPriceOpening', 'contractPrice'];
  for (const field of order) {
    const price = onePrice(bid.priceParts[field], bid[field], bid.currency);
    if (price !== null && price !== 'several') {
      return { price: price.amount, currency: price.currency };
    }
  }
  return { price: null, currency: bid.currency };
}

/**
 * The award's prices for its one-currency columns: an amount stays only when
 * it is a single price in the row's currency. A contract signed in another
 * currency or in several is null there and whole in `price_parts`.
 */
function inRowCurrency(details: AwardDetails, field: PriceField): string | null {
  const price = onePrice(details.priceParts[field], details[field], details.currency);
  if (price === null || price === 'several') {
    return null;
  }
  const same =
    price.currency === null ||
    details.currency === null ||
    price.currency.trim().toUpperCase() === details.currency.trim().toUpperCase();
  return same ? price.amount : null;
}

function bidderRows(
  bids: readonly AwardBid[],
  role: BidderRole,
): {
  readonly rows: AwardBidderRow[];
  readonly anonymous: number;
} {
  const rows: AwardBidderRow[] = [];
  let anonymous = 0;
  bids.forEach((bid, position) => {
    const lead = bid.members[0];
    if (lead === undefined) {
      return;
    }
    if (lead.anonymous || isAnonymousAwardee(lead.name)) {
      anonymous += 1;
      return;
    }
    const nameKey = companyNameKey(lead.name);
    if (nameKey === '') {
      return;
    }
    rows.push({
      role,
      // Published order within the role, kept even when an anonymous bid is skipped.
      position,
      name: lead.name,
      nameKey,
      reference: lead.reference,
      address: lead.address,
      country: lead.country,
      ...bidPrice(bid, role),
      priceParts: bid.priceParts,
      rejectionReason: bid.rejectionReason,
      // Every member in published order when the bid is a joint venture.
      jvMembers: bid.members.length > 1 ? bid.members.map((member) => member.name) : [],
    });
  });
  return { rows, anonymous };
}

/**
 * One parse as rows (L-14). The winner columns flatten the lead of the first
 * awarded bid only: a joint venture spread across them would double-count the
 * contract or name a firm that does not exist. Upstream's "Individual
 * Consultant" placeholder (1 744 legacy awards) sets `is_anonymous` and leaves
 * the supplier empty, so it never becomes the largest "firm" in the archive.
 *
 * A parse that found nothing usable is still a row at the current parser
 * version: without it the sweep re-selects the same unusable notices every
 * cycle and never reaches the rest (a legacy defect).
 */
export function awardRows(details: AwardDetails, noticeDate: string | null, now: Date): AwardRows {
  const anonymous = details.winnerAnonymous;
  const winner = anonymous ? null : details.winner;
  const winnerKey = winner === null ? '' : companyNameKey(winner.name);
  const awarded = bidderRows(details.awarded, 'awarded');
  const evaluated = bidderRows(details.evaluated, 'evaluated');
  const rejected = bidderRows(details.rejected, 'rejected');
  return {
    award: {
      awardDate: details.awardDate ?? noticeDate,
      contractDuration: details.contractDuration,
      currency: details.currency,
      bidOpeningPrice: inRowCurrency(details, 'bidPriceOpening'),
      evaluatedPrice: inRowCurrency(details, 'evaluatedPrice'),
      contractPrice: inRowCurrency(details, 'contractPrice'),
      priceParts: details.priceParts,
      supplierName: winner?.name ?? null,
      supplierNameKey: winnerKey === '' ? null : winnerKey,
      supplierCountry: winner?.country ?? null,
      isAnonymous: anonymous,
      parserVersion: details.parserVersion,
      parsedAt: now,
    },
    bidders: [...awarded.rows, ...evaluated.rows, ...rejected.rows],
    anonymousBids: awarded.anonymous + evaluated.anonymous + rejected.anonymous,
  };
}
