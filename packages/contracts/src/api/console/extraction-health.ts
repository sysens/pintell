import { z } from 'zod';

const countSchema = z.number().int().nonnegative();
const rateSchema = z.number().min(0).max(1).nullable();

/**
 * Extraction health over the last `windowDays` of public extraction runs (summary
 * runs excluded). Rates are null over an empty window: no runs is not 0% failure.
 */
export const extractionQualitySchema = z.object({
  windowDays: z.number().int().positive(),
  runs: countSchema,
  failed: countSchema,
  degraded: countSchema,
  /** Failed and degraded runs over all runs of the window. */
  failureRate: rateSchema,
  /** Requirements whose quote and numbers were found in the source, over those checked. */
  groundingRate: rateSchema,
  notFound: countSchema,
  valueMismatch: countSchema,
  /** Verified requirements whose tree names only profile fields, over verified requirements. */
  evaluableShare: rateSchema,
  /** The prompt version the deployment writes now. */
  currentPromptVersion: z.string(),
  /** Runs of the window per prompt version, most used first. */
  promptVersions: z.array(z.object({ version: z.string(), runs: countSchema })),
  /** Stored public requirements read by an older prompt: they change only when re-read. */
  outdatedRequirements: countSchema,
});
export type ExtractionQuality = z.infer<typeof extractionQualitySchema>;

/**
 * The ceilings on public (non-upload) extraction spend. Past either one only
 * the free rule layer runs until the day or the month turns.
 */
export const extractionSpendingSchema = z.object({
  dailyCapUsd: z.number().nonnegative(),
  monthlyCapUsd: z.number().nonnegative(),
  spentTodayUsd: z.number().nonnegative(),
  spentMonthUsd: z.number().nonnegative(),
  capped: z.enum(['daily', 'monthly']).nullable(),
});
export type ExtractionSpending = z.infer<typeof extractionSpendingSchema>;
