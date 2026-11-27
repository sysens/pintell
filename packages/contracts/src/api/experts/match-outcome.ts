import { z } from 'zod';

/**
 * How a profile stands to one thing a position asks. `partial`: the profile
 * shows some of what is asked (seven of ten years, two of three languages).
 * `unknown`: the profile does not say — never counted as a miss.
 */
export const MATCH_OUTCOMES = ['met', 'partial', 'unmet', 'unknown'] as const;
export const matchOutcomeSchema = z.enum(MATCH_OUTCOMES);
export type MatchOutcome = z.infer<typeof matchOutcomeSchema>;
