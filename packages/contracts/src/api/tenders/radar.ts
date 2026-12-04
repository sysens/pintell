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
 * The Bank rule a check measures against, quoted verbatim from the
 * Regulations (`title`, `edition`) at `url`. Source text: never translated.
 */
export const radarRuleSchema = z.object({
  paragraph: z.string().max(200),
  quote: z.string().max(4000),
  /** Exact substrings of `quote` that carry the rule. */
  highlights: z.array(z.string().max(500)).max(12),
  title: z.string().max(200),
  url: httpUrlSchema,
  edition: z.number().int().positive(),
});
export type RadarRule = z.infer<typeof radarRuleSchema>;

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
  /**
   * The check's Bank rule, added by the API from the radar's catalogue (stored
   * results carry none). Absent for a check that compares facts or peers.
   */
  rule: radarRuleSchema.optional(),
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

const countSchema = z.number().int().nonnegative();

/**
 * A project's notices by the most serious level the radar raised on each
 * (its own and its award's checks) under the current rules; `checked` counts
 * every notice with a current radar, so the rest raised nothing. `high` lists
 * the newest notices flagged high.
 */
export const radarNoticeLevelsSchema = z.object({
  checked: countSchema,
  counts: z.object({ high: countSchema, medium: countSchema, low: countSchema, info: countSchema }),
  high: z.array(z.object({ id: noticeIdSchema, title: z.string().max(2000).nullable() })).max(10),
});
export type RadarNoticeLevels = z.infer<typeof radarNoticeLevelsSchema>;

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
    /** A project's radar only: its notices by top level. Absent on a notice's radar. */
    noticeLevels: radarNoticeLevelsSchema.optional(),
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
