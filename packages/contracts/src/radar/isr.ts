import { z } from 'zod';

import { isoDateSchema } from '../api/common.js';

/**
 * A World Bank Implementation Status and Results Report as the radar stores
 * it (`project_isr_reports.report`): read from the text the Bank publishes
 * beside the PDF, validated on write like every JSONB column.
 */

/** The Bank's six-point rating scale, best first. */
export const RATING_LEVELS = [
  'Highly Satisfactory',
  'Satisfactory',
  'Moderately Satisfactory',
  'Moderately Unsatisfactory',
  'Unsatisfactory',
  'Highly Unsatisfactory',
] as const;
export const ratingLevelSchema = z.enum(RATING_LEVELS);
export type RatingLevel = z.infer<typeof ratingLevelSchema>;

const quote = z.string().max(2000);
const page = z.number().int().positive().nullable();

export const isrRatingSchema = z.object({
  /** Null in a project's first ISR, which has no previous rating. */
  previous: ratingLevelSchema.nullable(),
  current: ratingLevelSchema,
  quote,
  page,
});
export type IsrRating = z.infer<typeof isrRatingSchema>;

/**
 * One row of "7.2 Disbursements (by loan)", amounts in US$ millions; in the
 * 2010–2015 template ("Disbursements (in Millions)"), in `currency` millions.
 */
export const isrLoanSchema = z.object({
  id: z.string().max(40),
  status: z.string().max(40),
  /** The currency the older template prints (`XDR`, `USD`, `EUR`); absent means US$. */
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  original: z.number(),
  revised: z.number(),
  cancelled: z.number(),
  disbursed: z.number(),
  undisbursed: z.number(),
  percent: z.number(),
  quote,
  page,
});
export type IsrLoan = z.infer<typeof isrLoanSchema>;

/** One row of "7.3 Key Dates (by loan)". */
export const isrLoanDatesSchema = z.object({
  id: z.string().max(40),
  status: z.string().max(40),
  approval: isoDateSchema,
  signing: isoDateSchema,
  effectiveness: isoDateSchema,
  originalClosing: isoDateSchema,
  revisedClosing: isoDateSchema,
  quote,
  page,
});
export type IsrLoanDates = z.infer<typeof isrLoanDatesSchema>;

export const isrReportSchema = z.object({
  documentId: z.string().max(200),
  /** The PDF a reader opens; evidence pages refer to it. */
  url: z.string().max(2048).nullable(),
  sequence: z.number().int().positive().nullable(),
  archivedOn: isoDateSchema.nullable(),
  pdo: isrRatingSchema.nullable(),
  implementation: isrRatingSchema.nullable(),
  loans: z.array(isrLoanSchema).max(40),
  loanDates: z.array(isrLoanDatesSchema).max(40),
  /** Approval dates of restructurings, oldest first. */
  restructurings: z.array(isoDateSchema).max(40),
  /** Task team leader and co-leaders as the cover names them. */
  teamLeaders: z.array(z.string().max(200)).max(10),
  teamLeaderQuote: z.string().max(500).nullable(),
});
export type IsrReport = z.infer<typeof isrReportSchema>;
