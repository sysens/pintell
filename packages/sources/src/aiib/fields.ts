import type { OpportunityKind } from '@pintell/contracts';
import { AWARD_NOTICE_TYPE } from '@pintell/domain/tenders';

import { isoDate } from '../shared/dates.js';
import { collapseWhitespace } from '../shared/text.js';
import type { AiibRow } from './listing-parser.js';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

function monthOf(name: string): number {
  return MONTHS.findIndex(
    (month) =>
      name === month || name === month.slice(0, 3) || (month === 'september' && name === 'sept'),
  );
}

/**
 * AIIB types its dates by hand, so one column holds `Sep 28, 2026`,
 * `July 12, 2024`, `Aug. 1, 2025` and `June19,2026`: a month name in full or
 * cut short (with or without a stop), then the day and the year.
 */
export function aiibDate(value: string): string | null {
  const match = /^([A-Za-z]{3,9})\.?\s*(\d{1,2})\s*,?\s*(\d{4})$/u.exec(value.trim());
  if (match === null) return null;
  const month = monthOf((match[1] ?? '').toLowerCase());
  return month < 0 ? null : isoDate(Number(match[3]), month + 1, Number(match[2]));
}

const REQUEST_FOR_EOI = 'Request for Expression of Interest';
const INVITATION_FOR_BIDS = 'Invitation for Bids';

/** A change to an earlier notice keeps its own label, so the notice is not listed twice. */
const REVISION =
  /\b(addend\w*|amendment|corrigend\w*|extension|cancel\w*|clarification|supplemental bulletin|rejection)\b/u;
const EXPRESSION_OF_INTEREST = /\b(expressions? of interest|eoi)\b/u;
const BIDDING =
  /\b(specific (procurement|project) notice|invitation for (bids?|tenders?)|request for (bids?|tenders?|proposals?)|pre-?qualification|tender notice)\b/u;
const FORECAST =
  /\b(general procurement (notice|plan)|procurement plan|market engagement|advance (contracting|procurement) notice)\b/u;

function typeKey(row: AiibRow): string {
  return collapseWhitespace(row.tp).toLowerCase();
}

/**
 * The shared wording for what a vendor can respond to (`OPPORTUNITY_NOTICE_TYPES`),
 * the award wording for a contract award, and AIIB's own label for everything else.
 */
export function aiibNoticeType(row: AiibRow): string {
  const type = typeKey(row);
  if (type.startsWith('contract award')) return AWARD_NOTICE_TYPE;
  if (REVISION.test(type)) return collapseWhitespace(row.tp);
  if (EXPRESSION_OF_INTEREST.test(type)) return REQUEST_FOR_EOI;
  if (BIDDING.test(type)) return INVITATION_FOR_BIDS;
  return collapseWhitespace(row.tp);
}

/** Plans and general notices announce procurement still to come: the forecast. */
export function aiibOpportunityKind(row: AiibRow): OpportunityKind {
  const type = typeKey(row);
  const plan = collapseWhitespace(row.ct).toLowerCase() === 'procurement plan';
  return plan || (FORECAST.test(type) && !REVISION.test(type)) ? 'upcoming' : 'current';
}

export function isAiibAward(row: AiibRow): boolean {
  return aiibNoticeType(row) === AWARD_NOTICE_TYPE;
}

/** A contract's own description, else what was published for which project. */
export function aiibTitle(row: AiibRow): string {
  const description = collapseWhitespace(row.ds);
  if (description !== '') return description;
  return [collapseWhitespace(row.tp), collapseWhitespace(row.pj)]
    .filter((part) => part !== '')
    .join(': ');
}

/** `N/A`, `Multicountry` or a blank member names no one country. */
export function aiibCountry(row: AiibRow): string | null {
  const name = collapseWhitespace(row.mb);
  return /^(n\/a|multi-?country|regional)?$/iu.test(name) ? null : name;
}
