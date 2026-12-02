import type { AwardPriceParts } from '@pintell/contracts';

import {
  absorbPrice,
  emptyPrices,
  parseBidderBlock,
  type BidDraft,
  type CompanyDraft,
} from './award-bidders.js';
import {
  AWARD_DATE_LABELS,
  AWARDED_LABELS,
  DURATION_LABEL,
  EVALUATED_LABELS,
  REJECTED_LABELS,
  findDate,
  toLines,
  valueAfter,
} from './award-lines.js';

/**
 * Structured competitor data from Contract Award notices.
 *
 * Upstream publishes the winner, prices and duration only as prose inside the
 * notice body, generated from a template — so a line-oriented parser is both
 * more accurate and far cheaper than a model. Two templates share the notice
 * type `Contract Award`, and their labels differ in every position that
 * matters (date, awardee heading, price block): a parser that knew only the
 * first dropped 2,989 of 16,806 mirrored award notices.
 */

/**
 * Bump whenever the output for an already-stored notice can change; the worker
 * re-parses every award stored under an older version, since re-parsing reads
 * text already held and a fix otherwise reaches only notices arriving after it.
 *
 * 1–3 were the legacy parser (3 = Small Assignment template). 4 is this port:
 * bids grouped by price block (joint-venture members and per-bid prices),
 * anonymous awardees flagged, repeated awarded sections (lots) kept rather than
 * overwritten, inline label values read, invalid amounts refused. 6 reads
 * consulting notices' `Evaluated Firm(s)`, `Rejected Firm(s)` and `Final
 * Evaluation Price` (the feed's own parser counts to 5, so this skips it). 7
 * keeps every currency part of a price (`USD 9,526,957.95; UZS
 * 20,732,732,614.47`), where 6 kept the first and filed it under the first
 * currency the notice printed.
 */
export const AWARD_PARSER_VERSION = 7;

export type AwardTemplate = 'contract_award' | 'small_assignment';

export interface AwardCompany {
  readonly name: string;
  /** Upstream's supplier id, the trailing `(851176)` on the company line. */
  readonly reference: string | null;
  /** Address lines joined with newlines; null when upstream printed none. */
  readonly address: string | null;
  readonly country: string | null;
  /**
   * True for upstream's placeholder where the contract went to an individual it
   * does not name. 1,744 legacy awards carry it; promoted to a winner it would
   * invent the largest "firm" in the archive.
   */
  readonly anonymous: boolean;
}

/** One bid as the notice prints it: its companies, then its price block. */
export interface AwardBid {
  /** Published order, lead first; more than one member is a joint venture. */
  readonly members: readonly AwardCompany[];
  /**
   * The first currency printed in the bid's prices: an ISO code (`USD`) in the
   * main template, a currency name as printed in the other. A price in another
   * currency, or in several, is only right in `priceParts`.
   */
  readonly currency: string | null;
  /** Exact decimal strings, for `numeric` columns: the first amount printed for each. */
  readonly bidPriceOpening: string | null;
  readonly evaluatedPrice: string | null;
  readonly contractPrice: string | null;
  /** Every price as printed, each currency part with its own code. */
  readonly priceParts: AwardPriceParts;
  /** Rejected bids only: why upstream ruled them out. */
  readonly rejectionReason: string | null;
}

export interface AwardDetails {
  readonly parserVersion: number;
  readonly template: AwardTemplate | null;
  /** `YYYY-MM-DD`: the notification date, or the signature date in the Small Assignment template. */
  readonly awardDate: string | null;
  readonly contractDuration: string | null;
  /** The award's own price block: the first values the notice prints, which are the winner's. */
  readonly currency: string | null;
  readonly bidPriceOpening: string | null;
  readonly evaluatedPrice: string | null;
  readonly contractPrice: string | null;
  readonly priceParts: AwardPriceParts;
  /**
   * The lead company of the first awarded bid, or null when upstream named
   * nobody. One company: counting wins by a flattened joint venture would
   * double-count the contract or name a company that does not exist.
   */
  readonly winner: AwardCompany | null;
  readonly winnerAnonymous: boolean;
  /** The three lists stay apart: losing on price and being ruled non-responsive are different facts. */
  readonly awarded: readonly AwardBid[];
  readonly evaluated: readonly AwardBid[];
  readonly rejected: readonly AwardBid[];
}

const ANONYMOUS_AWARDEES: ReadonlySet<string> = new Set(['individual consultant', 'individual']);

/** Whether a winner name is upstream's placeholder for an unnamed individual. */
export function isAnonymousAwardee(name: string): boolean {
  return ANONYMOUS_AWARDEES.has(name.replace(/\s+/g, ' ').trim().toLowerCase());
}

export function isJointVenture(bid: AwardBid): boolean {
  return bid.members.length > 1;
}

/** The awarded heading, which `Evaluated Bidder(s)` would also match on "bidder". */
function isAwardedHeading(lowered: string): boolean {
  return (
    !EVALUATED_LABELS.some((label) => lowered.includes(label)) &&
    AWARDED_LABELS.some((label) => lowered.includes(label))
  );
}

function detectTemplate(lines: readonly string[]): AwardTemplate | null {
  const lowered = lines.map((line) => line.toLowerCase());
  const has = (test: (line: string) => boolean): boolean => lowered.some(test);
  if (
    has((line) => line.includes('small assignment contract award')) ||
    has((line) => line.startsWith('contract signature date'))
  ) {
    return 'small_assignment';
  }
  if (
    has((line) => line.startsWith('date notification of award issued')) ||
    has((line) => line.includes('awarded bidder'))
  ) {
    return 'contract_award';
  }
  return has((line) => line.includes('awarded firm')) ? 'small_assignment' : null;
}

function toCompany(draft: CompanyDraft): AwardCompany {
  return {
    name: draft.name,
    reference: draft.reference,
    address: draft.addressLines.length === 0 ? null : draft.addressLines.join('\n'),
    country: draft.country,
    anonymous: isAnonymousAwardee(draft.name),
  };
}

function toBid(draft: BidDraft): AwardBid {
  return {
    members: draft.members.map(toCompany),
    ...draft.prices,
    rejectionReason: draft.rejectionReason,
  };
}

type Section = 'awarded' | 'evaluated' | 'rejected';

function sectionOf(lowered: string): Section | null {
  if (isAwardedHeading(lowered)) {
    return 'awarded';
  }
  if (EVALUATED_LABELS.some((label) => lowered.includes(label))) {
    return 'evaluated';
  }
  return REJECTED_LABELS.some((label) => lowered.includes(label)) ? 'rejected' : null;
}

/** Parses an award notice body (HTML or plain text). */
export function parseAwardText(noticeText: string | null | undefined): AwardDetails {
  const lines = toLines(noticeText ?? '');
  const prices = emptyPrices();
  const lists: Record<Section, BidDraft[]> = { awarded: [], evaluated: [], rejected: [] };
  let awardDate: string | null = null;
  let contractDuration: string | null = null;

  let index = 0;
  while (index < lines.length) {
    const lowered = (lines[index] ?? '').toLowerCase();
    const section = sectionOf(lowered);
    if (section !== null) {
      const block = parseBidderBlock(lines, index + 1, prices, section === 'rejected');
      // Several lots can each publish an awarded section; later ones append.
      lists[section].push(...block.bids);
      index = block.end;
      continue;
    }
    if (AWARD_DATE_LABELS.some((label) => lowered.startsWith(label))) {
      awardDate ??= findDate(lines, index);
    } else if (lowered.startsWith(DURATION_LABEL)) {
      contractDuration ??= valueAfter(lines, index, DURATION_LABEL, 2)?.slice(0, 64) ?? null;
    } else {
      absorbPrice(lines, index, [prices]);
    }
    index += 1;
  }

  const awarded = lists.awarded.map(toBid);
  const lead = awarded[0]?.members[0];
  return {
    parserVersion: AWARD_PARSER_VERSION,
    template: detectTemplate(lines),
    awardDate,
    contractDuration,
    ...prices,
    winner: lead === undefined || lead.anonymous ? null : lead,
    winnerAnonymous: lead?.anonymous ?? false,
    awarded,
    evaluated: lists.evaluated.map(toBid),
    rejected: lists.rejected.map(toBid),
  };
}

/**
 * Worth storing only when a winner or a price was found. An anonymous award
 * with a price is kept — the contract and its price are real, it just names
 * nobody.
 */
export function isUsefulAward(details: AwardDetails): boolean {
  return (
    details.winner !== null || details.contractPrice !== null || details.evaluatedPrice !== null
  );
}
