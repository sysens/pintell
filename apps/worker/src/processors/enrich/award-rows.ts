import type { BidderRole } from '@pintell/contracts';
import type { awardBidders, contractAwards } from '@pintell/db/schema';
import {
  type AwardBid,
  type AwardDetails,
  companyNameKey,
  isAnonymousAwardee,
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

/**
 * The one price a bidder row carries, most final first: what the contract was
 * signed at, what the evaluation made of the bid, what was read out at opening.
 */
function bidPrice(bid: AwardBid, role: BidderRole): string | null {
  const order =
    role === 'awarded'
      ? [bid.contractPrice, bid.evaluatedPrice, bid.bidPriceOpening]
      : [bid.evaluatedPrice, bid.bidPriceOpening, bid.contractPrice];
  return order.map(amount).find((price) => price !== null) ?? null;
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
      price: bidPrice(bid, role),
      currency: bid.currency,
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
      bidOpeningPrice: amount(details.bidPriceOpening),
      evaluatedPrice: amount(details.evaluatedPrice),
      contractPrice: amount(details.contractPrice),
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
