import type { AwardPriceParts, MoneyPart } from '@pintell/contracts';

import {
  AMOUNT_LABEL,
  PRICE_LABELS,
  REJECTION_REASON_LABEL,
  SECTION_HEADINGS,
  bareLabel,
  cleanCurrencyName,
  findMoney,
  isRecordLabel,
  looksLikeMoney,
  type PriceField,
} from './award-lines.js';

/** Prices and currency of a bid, or of the whole notice; the first value seen wins. */
export interface PriceDraft {
  /** The first currency printed in any price: one for all, which a price in another currency breaks. */
  currency: string | null;
  bidPriceOpening: string | null;
  evaluatedPrice: string | null;
  contractPrice: string | null;
  /** Each price as printed, every currency part with its own code. */
  priceParts: AwardPriceParts;
}

export interface CompanyDraft {
  readonly name: string;
  readonly reference: string | null;
  readonly addressLines: string[];
  country: string | null;
}

/** One bid: the companies that submitted it (several = a joint venture) and its price block. */
export interface BidDraft {
  readonly members: CompanyDraft[];
  readonly prices: PriceDraft;
  rejectionReason: string | null;
  /** A label or price has been read since the last company line: the next company opens a new bid. */
  closed: boolean;
}

/**
 * The trailing `(id)` on a company line: present on 1,534 of 1,535
 * awarded-bidder lines in the legacy corpus, so it identifies a company without
 * heuristics about capitalisation or length.
 */
const SUPPLIER_REF_RE = /\((\d{3,})\)\s*$/;
const COUNTRY_RE = /^country\s*:\s*(.+)$/i;
const NAME_RE = /^name\s*:\s*(.+)$/i;
const ADDRESS_RE = /^address\s*:\s*(.*)$/i;
/** Upstream writes a bare hyphen where a company published no address. */
const ADDRESS_PLACEHOLDERS: ReadonlySet<string> = new Set(['-', '--', 'n/a', 'na', '.']);
const MAX_NAME = 512;
const MAX_FIELD = 255;

export function emptyPrices(): PriceDraft {
  return {
    currency: null,
    bidPriceOpening: null,
    evaluatedPrice: null,
    contractPrice: null,
    priceParts: { bidPriceOpening: [], evaluatedPrice: [], contractPrice: [] },
  };
}

interface PriceReading {
  readonly field: PriceField;
  readonly currency: string | null;
  readonly amount: string | null;
  readonly parts: readonly MoneyPart[];
}

/**
 * The Small Assignment `Amount:` values: the currency, printed as a name
 * (`Kyrgyzstan Som (Kyrgyzstan Som)`) and kept as printed — mapping the names
 * onto ISO codes would be a fact this codebase has no source for — then the
 * number, which the template calls the contract amount.
 */
function readAmountBlock(lines: readonly string[], index: number): PriceReading {
  let currency: string | null = null;
  for (let position = index + 1; position <= index + 4 && position < lines.length; position += 1) {
    const line = lines[position] ?? '';
    if (isRecordLabel(line.toLowerCase())) {
      // Another label before any value: the empty block one notice in 2,989 has.
      break;
    }
    if (currency === null && !looksLikeMoney(line)) {
      currency = cleanCurrencyName(line);
      continue;
    }
    const { amount } = findMoney(lines, position);
    const parts = currency === null || amount === null ? [] : [{ currency, amount }];
    return { field: 'contractPrice', currency, amount, parts };
  }
  return { field: 'contractPrice', currency, amount: null, parts: [] };
}

/** The price a label at `index` introduces, or null when the line is not a price label. */
function readPrice(lines: readonly string[], index: number): PriceReading | null {
  const lowered = (lines[index] ?? '').toLowerCase();
  const label = PRICE_LABELS.find(([candidate]) => lowered.startsWith(candidate));
  if (label !== undefined) {
    return { field: label[1], ...findMoney(lines, index) };
  }
  return bareLabel(lowered) === AMOUNT_LABEL ? readAmountBlock(lines, index) : null;
}

function applyPrice(draft: PriceDraft, reading: PriceReading): void {
  draft.currency ??= reading.currency;
  if (reading.amount !== null && draft[reading.field] === null) {
    draft[reading.field] = reading.amount;
  }
  if (reading.parts.length > 0 && draft.priceParts[reading.field].length === 0) {
    draft.priceParts[reading.field] = [...reading.parts];
  }
}

/**
 * Reads a price label at `index` into every draft given; true when the line was
 * one. First value wins, which makes the notice-level prices the winner's: the
 * awarded section is published before the evaluated and rejected ones.
 */
export function absorbPrice(
  lines: readonly string[],
  index: number,
  drafts: readonly PriceDraft[],
): boolean {
  const reading = readPrice(lines, index);
  if (reading === null) {
    return false;
  }
  drafts.forEach((draft) => {
    applyPrice(draft, reading);
  });
  return true;
}

function newCompany(value: string): CompanyDraft {
  const text = value.trim();
  const match = SUPPLIER_REF_RE.exec(text);
  return {
    name: (match === null ? text : text.slice(0, match.index).trim()).slice(0, MAX_NAME),
    reference: match?.[1]?.slice(0, 64) ?? null,
    addressLines: [],
    country: null,
  };
}

function openBid(bids: BidDraft[]): BidDraft {
  const bid: BidDraft = {
    members: [],
    prices: emptyPrices(),
    rejectionReason: null,
    closed: false,
  };
  bids.push(bid);
  return bid;
}

function appendAddress(company: CompanyDraft | null, value: string): void {
  const text = value.trim();
  if (company !== null && text !== '' && !ADDRESS_PLACEHOLDERS.has(text.toLowerCase())) {
    company.addressLines.push(text);
  }
}

/**
 * Reads one bidder section into bids and says where it ended.
 *
 * A company is delimited by its company line — `Name: X` in the older template,
 * a bare `METAG INSAAT TICARET (851176)` in the current one — never by the
 * labels around it. A bid is delimited by its price block: the template prints
 * every bid's labels (with empty values when unpublished), so companies listed
 * one after another before a single block submitted one bid together. That is
 * how a joint venture's members are recovered — the legacy parser first filed
 * them in the winner's street address (438 JVs on re-parse), then as separate
 * bidders — while a lot split between firms, each with its own block, stays
 * separate bids.
 */
export function parseBidderBlock(
  lines: readonly string[],
  start: number,
  noticePrices: PriceDraft,
  captureRejectionReason: boolean,
): { readonly bids: BidDraft[]; readonly end: number } {
  const bids: BidDraft[] = [];
  let bid: BidDraft | null = null;
  let company: CompanyDraft | null = null;
  // Free text is address only while still in a company's header; the first
  // label ends it, so an interleaved `USD 9014065.00` is never a street.
  let inHeader = false;
  let awaitingReason = false;
  let index = start;

  for (; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const lowered = line.toLowerCase();
    if (SECTION_HEADINGS.some((heading) => lowered.includes(heading))) {
      break;
    }
    const named = NAME_RE.exec(line);
    const isCompanyLine = named !== null || SUPPLIER_REF_RE.test(line);
    if (awaitingReason) {
      awaitingReason = false;
      if (bid !== null && !isCompanyLine && !isRecordLabel(lowered)) {
        bid.rejectionReason = line.slice(0, MAX_FIELD);
        continue;
      }
    }
    if (isCompanyLine) {
      if (bid === null || bid.closed) {
        bid = openBid(bids);
      }
      company = newCompany(named?.[1] ?? line);
      bid.members.push(company);
      inHeader = true;
      continue;
    }
    if (absorbPrice(lines, index, bid === null ? [noticePrices] : [noticePrices, bid.prices])) {
      inHeader = false;
      if (bid !== null) {
        bid.closed = true;
      }
      continue;
    }
    if (isRecordLabel(lowered)) {
      inHeader = false;
      if (bid !== null) {
        bid.closed = true;
      }
      if (captureRejectionReason && lowered.startsWith(REJECTION_REASON_LABEL)) {
        const inline = line
          .slice(REJECTION_REASON_LABEL.length)
          .replace(/^[\s:]+/, '')
          .trim();
        if (inline !== '' && bid !== null) {
          bid.rejectionReason = inline.slice(0, MAX_FIELD);
        } else {
          awaitingReason = true;
        }
      }
      continue;
    }
    const country = COUNTRY_RE.exec(line);
    if (country !== null) {
      if (company !== null) {
        company.country = (country[1] ?? '').trim().slice(0, MAX_FIELD);
      }
      // The country closes the header: what follows belongs to a label.
      inHeader = false;
      continue;
    }
    const address = ADDRESS_RE.exec(line);
    if (address !== null) {
      appendAddress(company, address[1] ?? '');
    } else if (company === null) {
      // A first company with neither `Name:` nor `(id)` (one notice in 1,535) is
      // taken at face value: that names the bidder, where skipping names nobody.
      bid = openBid(bids);
      company = newCompany(line);
      bid.members.push(company);
      inHeader = true;
    } else if (inHeader) {
      appendAddress(company, line);
    }
  }
  return { bids, end: index };
}
