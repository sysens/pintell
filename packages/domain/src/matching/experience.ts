import {
  CONSULTING_SUBCATEGORIES,
  TENDER_CATEGORIES,
  type ConsultingSubcategory,
  type ProfileRecord,
  type TenderCategory,
  type VendorCapability,
} from '@pintell/contracts';

import { classifyCategory } from '../tenders/categories.js';
import { classifySubcategory } from '../tenders/subcategories.js';
import { asNumber } from './money.js';
import type { DimensionOutcome, MatchReason, MatchTender } from './types.js';
import {
  CONTRACT_RECENCY_YEARS,
  EXPERIENCE_SPLIT,
  TARGET_EXPERIENCE_YEARS,
  TARGET_SIMILAR_CONTRACTS,
} from './weights.js';

const CATEGORIES: ReadonlySet<string> = new Set(TENDER_CATEGORIES);
const TRADES: ReadonlySet<string> = new Set(CONSULTING_SUBCATEGORIES);

function isCategory(value: string): value is TenderCategory {
  return CATEGORIES.has(value);
}

function isTrade(value: string): value is ConsultingSubcategory {
  return TRADES.has(value);
}

function text(record: ProfileRecord, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The direction and trade of one declared contract. A `sector` written as a
 * vocabulary value (`construction`, `audit`) is taken at its word; free text is
 * read by the same keyword rules that classify notices, so a vendor's
 * "Road rehabilitation, Samarkand" and a tender's title are judged alike.
 */
function contractKind(record: ProfileRecord): {
  category: TenderCategory;
  trade: ConsultingSubcategory | null;
} {
  const sector = text(record, 'sector').toLowerCase();
  if (isTrade(sector) && sector !== 'other') {
    return { category: 'consulting', trade: sector };
  }
  const description = `${text(record, 'sector')} ${text(record, 'description')}`;
  const category = isCategory(sector) ? sector : classifyCategory({ description }).category;
  const trade = classifySubcategory({ category, description }).subcategory;
  return { category, trade: trade === 'other' ? null : trade };
}

/**
 * Whether a declared contract is experience of the tender's kind. Inside
 * Consulting the trade must agree when both are known; a contract whose trade
 * the rules cannot place is not evidence against it.
 */
function isSimilar(
  record: ProfileRecord,
  tender: MatchTender,
  asOf: Date | null | undefined,
): boolean {
  if (record.successfully_completed === false) {
    return false;
  }
  const year = asNumber(record.completed_year);
  if (
    asOf !== null &&
    asOf !== undefined &&
    year !== null &&
    year < asOf.getUTCFullYear() - CONTRACT_RECENCY_YEARS
  ) {
    return false;
  }
  const kind = contractKind(record);
  if (kind.category !== tender.category) {
    return false;
  }
  const wanted = tender.subcategory === 'other' ? null : tender.subcategory;
  return wanted === null || kind.trade === null || kind.trade === wanted;
}

const percent = (value: number, target: number): number =>
  Math.round(Math.min(1, value / target) * 100);

/**
 * Experience fit: similar completed contracts (70%) and general years of
 * experience (30%). An undeclared collection or scalar is unknown and says
 * which; a collection declared empty is a genuine zero.
 */
export function scoreExperience(
  tender: MatchTender,
  capability: VendorCapability,
  asOf?: Date | null,
): DimensionOutcome {
  const reasons: MatchReason[] = [];
  const contracts = capability.collections.contracts;
  const years = asNumber(capability.scalars.general_experience_years);

  let contractsScore: number | null = null;
  if (contracts === undefined) {
    reasons.push({ code: 'experience_unknown', params: { missing: 'contracts' } });
  } else if (tender.category === 'unknown' || tender.category === 'other') {
    reasons.push({ code: 'experience_unknown', params: { missing: 'tender_category' } });
  } else {
    const similar = contracts.filter((record) => isSimilar(record, tender, asOf)).length;
    contractsScore = percent(similar, TARGET_SIMILAR_CONTRACTS);
    reasons.push({
      code:
        similar >= TARGET_SIMILAR_CONTRACTS
          ? 'experience_contracts_met'
          : 'experience_contracts_short',
      params: { count: similar, target: TARGET_SIMILAR_CONTRACTS },
    });
  }

  let yearsScore: number | null = null;
  if (years === null) {
    reasons.push({ code: 'experience_unknown', params: { missing: 'general_experience_years' } });
  } else {
    yearsScore = percent(Math.max(0, years), TARGET_EXPERIENCE_YEARS);
    reasons.push({
      code: years >= TARGET_EXPERIENCE_YEARS ? 'experience_years_met' : 'experience_years_short',
      params: { years, target: TARGET_EXPERIENCE_YEARS },
    });
  }

  if (contractsScore !== null && yearsScore !== null) {
    const score = Math.round(
      EXPERIENCE_SPLIT.contracts * contractsScore + EXPERIENCE_SPLIT.years * yearsScore,
    );
    return { score, reasons };
  }
  return { score: contractsScore ?? yearsScore, reasons };
}
