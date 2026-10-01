import type { ConsultingSubcategory, OrganizationKind, TenderCategory } from '@pintell/contracts';

import type { ScoredCategory } from '../tenders/category-keywords.js';
import type { DimensionOutcome, MatchOrganization, MatchReason, MatchTender } from './types.js';
import {
  RELATED_DIRECTIONS,
  SECTOR_SCORES,
  SEMANTIC_CEILING,
  SEMANTIC_FLOOR,
  SEMANTIC_SHARE_OF_SECTOR,
} from './weights.js';

/** Maps a raw cosine similarity onto 0–100 through the calibrated band; null when absent or invalid. */
export function calibrateSimilarity(similarity: number | null | undefined): number | null {
  if (similarity === null || similarity === undefined || !Number.isFinite(similarity)) {
    return null;
  }
  const clamped = Math.min(1, Math.max(0, similarity));
  const scaled = (clamped - SEMANTIC_FLOOR) / (SEMANTIC_CEILING - SEMANTIC_FLOOR);
  return Math.round(Math.min(1, Math.max(0, scaled)) * 100);
}

function isScored(category: TenderCategory): category is ScoredCategory {
  return category !== 'other' && category !== 'unknown';
}

/** A consulting trade is informative only when the rules could place it. */
function specificTrade(
  subcategory: ConsultingSubcategory | null | undefined,
): ConsultingSubcategory | null {
  return subcategory === null || subcategory === undefined || subcategory === 'other'
    ? null
    : subcategory;
}

/**
 * Who may answer: an individual-consultant selection is not open to a firm, and
 * a firm selection not to a person working alone.
 */
function audienceBlocks(tender: MatchTender, kind: OrganizationKind): boolean {
  if (
    tender.category !== 'consulting' ||
    tender.audience === null ||
    tender.audience === undefined
  ) {
    return false;
  }
  return tender.audience === 'individual' ? kind !== 'individual' : kind === 'individual';
}

interface DirectionFit {
  readonly score: number;
  readonly reason: MatchReason;
}

function directionFit(
  category: ScoredCategory,
  subcategory: ConsultingSubcategory | null,
  organization: MatchOrganization,
): DirectionFit {
  const sectors = new Set(organization.sectors);
  const trades = new Set(organization.subcategories ?? []);
  if (sectors.has(category)) {
    // Inside Consulting the trade is the direction (legacy D37b): an audit firm
    // is not an engineering supervisor because both are "consulting".
    if (
      category === 'consulting' &&
      subcategory !== null &&
      trades.size > 0 &&
      !trades.has(subcategory)
    ) {
      return {
        score: SECTOR_SCORES.otherTrade,
        reason: { code: 'sector_related', params: { category, subcategory, basis: 'other_trade' } },
      };
    }
    return {
      score: SECTOR_SCORES.match,
      reason: {
        code: 'sector_match',
        params: subcategory === null ? { category } : { category, subcategory },
      },
    };
  }
  const adjacent = RELATED_DIRECTIONS[category].find((related) => sectors.has(related));
  const itAdvisory =
    (category === 'it' && sectors.has('consulting') && trades.has('it_advisory')) ||
    (category === 'consulting' && subcategory === 'it_advisory' && sectors.has('it'));
  if (adjacent !== undefined || itAdvisory) {
    return {
      score: SECTOR_SCORES.related,
      reason: {
        code: 'sector_related',
        params: { category, via: adjacent ?? (category === 'it' ? 'consulting' : 'it') },
      },
    };
  }
  return {
    score: SECTOR_SCORES.mismatch,
    reason: { code: 'sector_mismatch', params: { category } },
  };
}

/**
 * Sector fit: the tender's direction against the directions the vendor
 * declared, nudged by the embedding similarity when the index supplied one.
 * An unclassified tender or an undeclared profile is unknown, not a mismatch;
 * the similarity alone then decides, when there is one.
 */
export function scoreSector(
  tender: MatchTender,
  organization: MatchOrganization,
  semanticSimilarity?: number | null,
): DimensionOutcome {
  if (audienceBlocks(tender, organization.kind)) {
    return {
      score: SECTOR_SCORES.mismatch,
      reasons: [
        {
          code: 'sector_mismatch',
          params: { basis: 'audience', audience: tender.audience ?? 'unknown' },
        },
      ],
      gate: 'audience_mismatch',
    };
  }

  const semantic = calibrateSimilarity(semanticSimilarity);
  const category = tender.category;
  const fit =
    isScored(category) && organization.sectors.length > 0
      ? directionFit(category, specificTrade(tender.subcategory), organization)
      : null;

  if (fit === null) {
    const missing = isScored(category) ? 'organization_sectors' : 'tender_category';
    if (semantic === null) {
      return { score: null, reasons: [{ code: 'sector_unknown', params: { missing } }] };
    }
    return {
      score: semantic,
      reasons: [
        { code: 'sector_unknown', params: { missing } },
        {
          code: semantic >= SECTOR_SCORES.related ? 'sector_related' : 'sector_mismatch',
          params: { basis: 'semantic', similarity: semantic },
        },
      ],
    };
  }

  if (semantic === null) {
    return { score: fit.score, reasons: [fit.reason] };
  }
  const blended = Math.round(
    (1 - SEMANTIC_SHARE_OF_SECTOR) * fit.score + SEMANTIC_SHARE_OF_SECTOR * semantic,
  );
  return {
    score: blended,
    reasons: [{ ...fit.reason, params: { ...fit.reason.params, similarity: semantic } }],
  };
}
