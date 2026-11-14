import { z } from 'zod';

import { positionProfileShape } from '../../compliance/requirement.js';
import { groundingSchema } from '../../enums/compliance.js';
import { positionAssessmentSchema } from '../../enums/opportunity.js';
import { errorCodeSchema } from '../../primitives/errors.js';
import { idSchema, isoDateTimeSchema, localizedTextSchema, slugSchema } from '../common.js';
import { uploadTicketSchema } from '../documents/uploads.js';
import { expertDirectoryCardSchema } from './profile.js';

/*
 * An expert search: an organization uploads a tender document it holds (an
 * REOI, a Request for Proposals, Terms of Reference), the positions the
 * document asks for are read from it, and the directory is searched for
 * experts who fit each one. The document belongs to no notice of the
 * catalogue and is visible to its organization alone.
 */

const countSchema = z.number().int().nonnegative();

/**
 * Where a search stands, derived from its document and its reading:
 * `uploading` (the bytes have not landed), `processing` (text is being
 * extracted), `reading` (the model is reading it), then `ready` or `failed`.
 */
export const EXPERT_SEARCH_STATES = [
  'uploading',
  'processing',
  'reading',
  'ready',
  'failed',
] as const;
export const expertSearchStateSchema = z.enum(EXPERT_SEARCH_STATES);
export type ExpertSearchState = z.infer<typeof expertSearchStateSchema>;

/** The files a search accepts: what tender documents are published as. */
export const EXPERT_SEARCH_CONTENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const;

/**
 * The largest file a search takes: the ceiling of a vendor's tender uploads.
 * A Request for Proposals with its forms is a few megabytes.
 */
export const EXPERT_SEARCH_MAX_BYTES = 25 * 1024 * 1024;

/** `POST /v1/organization/expert-searches` */
export const createExpertSearchBodySchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[^\\/\p{Cc}]+$/u, 'Expected a file name without path separators'),
  contentType: z.enum(EXPERT_SEARCH_CONTENT_TYPES),
  sizeBytes: z.number().int().min(1).max(EXPERT_SEARCH_MAX_BYTES),
});
export type CreateExpertSearchBody = z.infer<typeof createExpertSearchBodySchema>;

/** The search that was opened and where to send the file's bytes. */
export const expertSearchTicketSchema = uploadTicketSchema.extend({ searchId: idSchema });
export type ExpertSearchTicket = z.infer<typeof expertSearchTicketSchema>;

/** What one reading states about a position, before anything is matched. */
const positionShape = {
  title: z.string(),
  count: z.number().int().min(1),
  isMandatory: z.boolean(),
  /** The minimum education and experience, in the document's words. */
  minimumQualifications: z.string().nullable(),
  personMonths: z.number().nonnegative().nullable(),
  assessment: positionAssessmentSchema.nullable(),
  ...positionProfileShape,
  /** The sentence of the document that names the position, verbatim. */
  evidenceQuote: z.string(),
};

/**
 * A position as a search stores it (`expert_searches.positions`): as read,
 * with whether its quote was found in the document. Only verified rows are
 * ever shown or matched.
 */
export const storedSearchPositionSchema = z.object({
  ...positionShape,
  /** A role of the directory taxonomy the reading filed it under, or null. */
  roleSlug: slugSchema.nullable(),
  grounding: groundingSchema,
});
export type StoredSearchPosition = z.infer<typeof storedSearchPositionSchema>;

/** What a position asks that a profile can be held against. */
export const MATCH_FACTORS = ['seat', 'title', 'experience', 'education', 'languages'] as const;
export const matchFactorSchema = z.enum(MATCH_FACTORS);
export type MatchFactor = z.infer<typeof matchFactorSchema>;

/** `unknown`: the profile does not say — never counted as a miss. */
export const MATCH_OUTCOMES = ['met', 'unmet', 'unknown'] as const;
export const matchOutcomeSchema = z.enum(MATCH_OUTCOMES);
export type MatchOutcome = z.infer<typeof matchOutcomeSchema>;

/** One directory expert held against one position. */
export const expertMatchSchema = z.object({
  expert: expertDirectoryCardSchema,
  /** 0 to 100: the share of what could be checked that the profile meets. */
  score: z.number().int().min(0).max(100),
  /** How much of what the position asks the profile says anything about, 0 to 1. */
  coverage: z.number().min(0).max(1),
  /** Only the factors the position states; a silent position asks nothing of them. */
  factors: z.array(z.object({ factor: matchFactorSchema, outcome: matchOutcomeSchema })),
});
export type ExpertMatch = z.infer<typeof expertMatchSchema>;

export const expertSearchPositionSchema = z.object({
  /** Stable within one search. */
  id: z.string().min(1),
  ...positionShape,
  /**
   * The directory seat (an expert category) the position is filled from; null
   * when none fits its title.
   */
  seat: z.object({ id: idSchema, slug: slugSchema, name: localizedTextSchema }).nullable(),
  /** The best-fitting experts of that seat, best first. */
  matches: z.array(expertMatchSchema),
  /** How many experts the seat holds; `matches` is the first few. */
  candidates: countSchema,
});
export type ExpertSearchPosition = z.infer<typeof expertSearchPositionSchema>;

export const expertSearchSchema = z.object({
  id: idSchema,
  title: z.string(),
  filename: z.string().nullable(),
  state: expertSearchStateSchema,
  /** Why it failed, for a failed search. */
  failureCode: errorCodeSchema.nullable(),
  positionsFound: countSchema,
  createdAt: isoDateTimeSchema,
});
export type ExpertSearch = z.infer<typeof expertSearchSchema>;

/** `GET /v1/organization/expert-searches` — the organization's searches, newest first. */
export const expertSearchListSchema = z.object({ items: z.array(expertSearchSchema) });
export type ExpertSearchList = z.infer<typeof expertSearchListSchema>;

/** `GET /v1/organization/expert-searches/:id` */
export const expertSearchDetailSchema = expertSearchSchema.extend({
  positions: z.array(expertSearchPositionSchema),
  /** Positions read whose quote was not found in the document: counted, never shown. */
  withheld: countSchema,
});
export type ExpertSearchDetail = z.infer<typeof expertSearchDetailSchema>;
