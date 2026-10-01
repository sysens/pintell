import type { MatchDimension } from '@pintell/contracts';

import type { ScoredCategory } from '../tenders/category-keywords.js';

/**
 * Every number the match score is made of, in one place.
 *
 * These are product decisions and are labelled as such: no procurement
 * regulation assigns weights to "fit", and inventing a source for them would be
 * the fabrication this codebase refuses elsewhere. Each states the property it
 * was chosen for, so a change is an argument about that property.
 */

/**
 * Dimension weights (sum 1).
 * - sector 0.35: a vendor in the wrong trade cannot use a tender at all, so the
 *   trade outweighs any single qualification (legacy D37a made the direction a
 *   precondition of the competitor panel for the same reason).
 * - experience 0.30: similar completed contracts are what evaluators actually
 *   score, and the hardest thing for a vendor to acquire before a deadline.
 * - financial 0.20: turnover is usually a pass/fail threshold — decisive when
 *   missed, adding nothing once comfortably met.
 * - geography 0.15: these tenders are internationally competed; local presence
 *   helps but disqualifies nobody.
 */
export const MATCH_WEIGHTS: Readonly<Record<MatchDimension, number>> = {
  sector: 0.35,
  experience: 0.3,
  financial: 0.2,
  geography: 0.15,
};

/** Sector scores by how the vendor's declared directions meet the tender's. */
export const SECTOR_SCORES = {
  /** Same direction (and same consulting trade, where both are known). */
  match: 100,
  /** An adjacent direction a vendor in it plausibly bids (see `RELATED_DIRECTIONS`). */
  related: 50,
  /** Consulting, but a different consulting trade: sharing "consulting" says little (legacy D37b). */
  otherTrade: 30,
  mismatch: 0,
} as const;

/**
 * Directions a vendor in the key direction plausibly bids in. Deliberately
 * short: supply-and-install contracts sit between supply and works, and IT
 * equipment is procured as goods (legacy D38 counted 223 `it` notices under the
 * goods code). Consulting relates to IT only through the `it_advisory` trade,
 * which the sector scorer handles on its own.
 */
export const RELATED_DIRECTIONS: Readonly<Record<ScoredCategory, readonly ScoredCategory[]>> = {
  construction: ['supply'],
  supply: ['construction', 'it'],
  it: ['supply'],
  services: [],
  consulting: [],
};

/**
 * Raw cosine similarity is not a probability: with sentence embeddings
 * unrelated texts rarely fall below ~0.5 and near-duplicates sit above ~0.85.
 * The band is mapped linearly onto 0–100. Re-measure it whenever the embedding
 * model changes — legacy D48 found genre dominating topic in that space.
 */
export const SEMANTIC_FLOOR = 0.5;
export const SEMANTIC_CEILING = 0.85;
/** Share of the sector score the embedding decides when the directions are also known. */
export const SEMANTIC_SHARE_OF_SECTOR = 0.3;

/**
 * Two similar completed contracts reach full experience marks: one is the
 * minimum any evaluator reads as experience of the kind, and a second shows it
 * was not a one-off.
 */
export const TARGET_SIMILAR_CONTRACTS = 2;
/** General experience at which the years part is full. */
export const TARGET_EXPERIENCE_YEARS = 5;
/** Contracts completed longer ago than this stop counting once `asOf` is given. */
export const CONTRACT_RECENCY_YEARS = 10;
/** How the experience dimension splits between similar contracts and general years. */
export const EXPERIENCE_SPLIT = { contracts: 0.7, years: 0.3 } as const;

/** Average annual turnover at this multiple of the estimated contract value earns full marks. */
export const TURNOVER_MULTIPLE_TARGET = 1.5;

/** Geography scores by the strongest presence found. */
export const GEOGRAPHY_SCORES = {
  /** Registered or with an office in a tender country. */
  registered: 100,
  /** Has completed contracts in a tender country. */
  worked: 80,
  /** Present in a neighbouring country of the same region. */
  region: 60,
  /** No presence nearby: a disadvantage in an international competition, not a bar. */
  none: 25,
} as const;

/**
 * The ceiling on the overall score when a gate failed — a mandatory criterion
 * actually failed (`blocked`), or the notice selects the other audience (a firm
 * where it wants an individual). Not zero: a blocked single vendor can still
 * qualify inside a joint venture, and the breakdown stays worth reading.
 */
export const MAX_SCORE_WHEN_GATED = 30;
