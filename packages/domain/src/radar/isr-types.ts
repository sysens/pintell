import { RATING_LEVELS, type RatingLevel } from '@pintell/contracts';

export type { IsrLoan, IsrLoanDates, IsrRating, IsrReport, RatingLevel } from '@pintell/contracts';
export { RATING_LEVELS };

/**
 * 6 for Highly Satisfactory down to 1. A project rated Moderately
 * Unsatisfactory or worse (3 or less) on its development objective or its
 * implementation progress is what the Bank calls a "problem project".
 */
export function ratingRank(level: RatingLevel): number {
  return RATING_LEVELS.length - RATING_LEVELS.indexOf(level);
}

export const PROBLEM_RANK = 3;
