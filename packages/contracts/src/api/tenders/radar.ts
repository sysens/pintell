import { z } from 'zod';

import {
  radarBasisSchema,
  radarCodeSchema,
  radarConfidenceSchema,
  radarEvidenceKindSchema,
  radarFindingKindSchema,
  radarOutcomeSchema,
  radarReasonSchema,
  radarScopeSchema,
  radarSeveritySchema,
} from '../../enums/radar.js';
import { httpUrlSchema, isoDateSchema, isoDateTimeSchema, noticeIdSchema } from '../common.js';

/** A plain value a finding records (a count, a share, a date, a name). */
export const radarFactSchema = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);
export type RadarFact = z.infer<typeof radarFactSchema>;

const factsSchema = z.record(z.string().max(64), radarFactSchema);

/**
 * One quoted piece of evidence. `quote` is verbatim from the source named by
 * `kind` (for `notice_fields` it is the published field values, shown as
 * such); `highlights` are exact substrings of the quote, never guessed.
 */
export const radarEvidenceSchema = z.object({
  kind: radarEvidenceKindSchema,
  quote: z.string().max(4000),
  highlights: z.array(z.string().max(500)).max(12),
  noticeId: noticeIdSchema.nullable(),
  url: httpUrlSchema.nullable(),
  /** Where in the source: a section name or a page. */
  locator: z.string().max(200).nullable(),
  page: z.number().int().positive().nullable(),
});
export type RadarEvidence = z.infer<typeof radarEvidenceSchema>;

export const radarFindingSchema = z.object({
  kind: radarFindingKindSchema,
  severity: radarSeveritySchema,
  confidence: radarConfidenceSchema,
  facts: factsSchema,
  evidence: z.array(radarEvidenceSchema).max(20),
});
export type RadarFinding = z.infer<typeof radarFindingSchema>;

/**
 * One radar's outcome. `checked` says what was looked at (how many notices,
 * which ISR), so a `clear` names its own coverage; `reason` says why a radar
 * did not run.
 */
export const radarResultSchema = z.object({
  code: radarCodeSchema,
  scope: radarScopeSchema,
  basis: radarBasisSchema,
  outcome: radarOutcomeSchema,
  severity: radarSeveritySchema.nullable(),
  reason: radarReasonSchema.nullable(),
  checked: factsSchema,
  findings: z.array(radarFindingSchema).max(40),
});
export type RadarResult = z.infer<typeof radarResultSchema>;

/** The data a radar run read and how old it was, so a reader can judge freshness. */
export const radarSourcesSchema = z.object({
  noticesCompared: z.number().int().nonnegative(),
  awardsCompared: z.number().int().nonnegative(),
  sanctionsFetchedAt: isoDateTimeSchema.nullable(),
  isrDate: isoDateSchema.nullable(),
  isrSequence: z.number().int().positive().nullable(),
  panelFetchedAt: isoDateTimeSchema.nullable(),
});
export type RadarSources = z.infer<typeof radarSourcesSchema>;

/**
 * The radar of one notice. `unsupported`: the radar covers World Bank
 * notices only. `pending`: not computed yet (a notice mirrored minutes ago).
 */
export const tenderRadarResponseSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('unsupported') }),
  z.object({ state: z.literal('pending') }),
  z.object({
    state: z.literal('ready'),
    computedAt: isoDateTimeSchema,
    rulesVersion: z.number().int().positive(),
    projectId: z.string().max(64).nullable(),
    results: z.array(radarResultSchema),
    sources: radarSourcesSchema,
    /**
     * A notice's radar only: its project's radar (the buyer's record and the
     * project's health) is not computed under the current rules yet, so those
     * checks are missing from `results` — not clean. Absent means false.
     */
    projectPending: z.boolean().optional(),
  }),
]);
export type TenderRadarResponse = z.infer<typeof tenderRadarResponseSchema>;

/**
 * The radar of one project: the buyer's record and the project's health, the
 * same for every notice of the project. Same shape as a notice's radar;
 * `unsupported` for a project of another bank.
 */
export const projectRadarResponseSchema = tenderRadarResponseSchema;
export type ProjectRadarResponse = TenderRadarResponse;
