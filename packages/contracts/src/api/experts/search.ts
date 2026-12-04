import { z } from 'zod';

import { positionProfileSchema, positionProfileShape } from '../../compliance/requirement.js';
import { groundingSchema } from '../../enums/compliance.js';
import { scanCheckSchema, textSourceSchema } from '../../enums/documents.js';
import { positionAssessmentSchema } from '../../enums/opportunity.js';
import { errorCodeSchema } from '../../primitives/errors.js';
import { idSchema, isoDateTimeSchema, localizedTextSchema, slugSchema } from '../common.js';
import { uploadTicketSchema } from '../documents/uploads.js';
import { evidenceCheckSchema, expertEvidenceSchema } from './evidence.js';
import { matchOutcomeSchema } from './match-outcome.js';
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
  /** For a quote read from a transcribed scan: what a second reading of its page says. */
  scanCheck: scanCheckSchema.optional(),
});
export type StoredSearchPosition = z.infer<typeof storedSearchPositionSchema>;

/**
 * What a member may correct of what the reading found about a position, and
 * confirms: the figures and the words a profile is held against. Every field,
 * null where the document states nothing.
 */
export const positionRequirementsSchema = positionProfileSchema.pick({
  generalExperienceYears: true,
  specificExperienceYears: true,
  specificExperience: true,
  similarAssignments: true,
  similarAssignmentYears: true,
  education: true,
  languageRequirements: true,
});
export type PositionRequirements = z.infer<typeof positionRequirementsSchema>;

/** `PUT /v1/organization/expert-searches/:id/positions/:positionId/requirements` */
export const confirmPositionRequirementsBodySchema = positionRequirementsSchema.strict();
export type ConfirmPositionRequirementsBody = z.infer<typeof confirmPositionRequirementsBodySchema>;

/**
 * A confirmation as a search keeps it (`expert_searches.confirmations`), by
 * position id. `title` is the position's as confirmed: a confirmation whose
 * title no longer matches the position at that place is not applied.
 */
export const storedPositionConfirmationSchema = z.object({
  title: z.string(),
  requirements: positionRequirementsSchema,
  /** The member's user id; null once that account is gone. */
  confirmedBy: z.string().nullable(),
  confirmedAt: isoDateTimeSchema,
});
export type StoredPositionConfirmation = z.infer<typeof storedPositionConfirmationSchema>;

/** A confirmation as a position shows it. */
export const positionConfirmationSchema = z.object({
  confirmedAt: isoDateTimeSchema,
  /** The member who confirmed, by name; null when the name is unknown. */
  confirmedBy: z.string().nullable(),
  /** The requirements differ from what the reading found. */
  edited: z.boolean(),
  /** What the reading found, before any correction. */
  asRead: positionRequirementsSchema,
});
export type PositionConfirmation = z.infer<typeof positionConfirmationSchema>;

/**
 * What a position asks that a profile can be held against: the seat it is
 * filled from, the role its title names (`title`), years in that specialty
 * (`specific`) and assignments held in it (`similar`), years of work overall
 * (`experience`), the degree (`education`) and what it is in (`field`), the
 * languages and the countries worked in (`region`).
 */
export const MATCH_FACTORS = [
  'seat',
  'title',
  'specific',
  'similar',
  'experience',
  'education',
  'field',
  'languages',
  'region',
] as const;
export const matchFactorSchema = z.enum(MATCH_FACTORS);
export type MatchFactor = z.infer<typeof matchFactorSchema>;

/** One thing a position asks, held against one profile. */
export const matchFactorResultSchema = z.object({
  factor: matchFactorSchema,
  outcome: matchOutcomeSchema,
  /** Welcome rather than required ("an advantage", "preferred"): it weighs half and never caps the score. */
  preferred: z.boolean().default(false),
  /** What the position asks, where it is a number: years, or assignments. */
  asked: z.number().nonnegative().nullable().default(null),
  /** What the profile shows of it, in the same unit. */
  held: z.number().nonnegative().nullable().default(null),
  /** The profile's own words the outcome rests on: a job title, a field of study, the languages listed. */
  evidence: z.string().nullable().default(null),
});
export type MatchFactorResult = z.infer<typeof matchFactorResultSchema>;

/** The highest score an expert shown to miss a required factor is given. */
export const MAX_SCORE_WITH_GAP = 59;

/** One directory expert held against one position. */
export const expertMatchSchema = z.object({
  expert: expertDirectoryCardSchema,
  /**
   * 0 to 100: the share of what could be checked that the profile meets, at
   * most `MAX_SCORE_WITH_GAP` when a required factor is shown unmet.
   */
  score: z.number().int().min(0).max(100),
  /** How much of what the position asks the profile says anything about, 0 to 1. */
  coverage: z.number().min(0).max(1),
  /** Only the factors the position states; a silent position asks nothing of them. */
  factors: z.array(matchFactorResultSchema),
  /**
   * What a model found in the profile for each requirement, once the
   * organization asked for the position's candidates to be checked; null
   * until then. Checked candidates stand first, by this evidence.
   */
  evidence: expertEvidenceSchema.nullable().default(null),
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
  /** Where the evidence check of these candidates stands. */
  evidenceCheck: evidenceCheckSchema.default({ state: 'idle', failureCode: null }),
  /**
   * For a search read from a transcribed scan: whether a second reading of
   * the page gives the quote the same words. Null when the document has a
   * text layer of its own, where the quote is the file's.
   */
  scanCheck: scanCheckSchema.nullable().default(null),
  /**
   * Whether a member confirmed what the position asks, and whether they
   * corrected it. The position's fields, its matches and any evidence check
   * already follow the confirmed requirements. Null until confirmed.
   */
  confirmation: positionConfirmationSchema.nullable().default(null),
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

/**
 * What a Request for Proposals' Data Sheet gives the three sub-criteria its
 * key experts are scored on, in points of 100: general qualifications,
 * adequacy for the assignment, experience in the region and language.
 */
export const groupWeightsSchema = z.object({
  general: z.number().int().min(0).max(100),
  adequacy: z.number().int().min(0).max(100),
  region: z.number().int().min(0).max(100),
});
export type GroupWeights = z.infer<typeof groupWeightsSchema>;

/** `GET /v1/organization/expert-searches/:id` */
export const expertSearchDetailSchema = expertSearchSchema.extend({
  positions: z.array(expertSearchPositionSchema),
  /** Positions read whose quote was not found in the document: counted, never shown. */
  withheld: countSchema,
  /**
   * Where the text that was read comes from. For a scan it is `transcribed`:
   * every quote shown was found in the model's transcription of the pages,
   * not in a text layer of the file, and the page says so.
   */
  textSource: textSourceSchema.nullable().default(null),
  /** Some pages of a transcribed scan were not read: a position stated there is not shown. */
  textIncomplete: z.boolean().default(false),
  /** The document's own weights of the fit's three groups; null where it states none (25/60/15 apply). */
  groupWeights: groupWeightsSchema.nullable().default(null),
});
export type ExpertSearchDetail = z.infer<typeof expertSearchDetailSchema>;
