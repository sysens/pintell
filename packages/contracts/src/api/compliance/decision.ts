import { z } from 'zod';

import { tenderRulesDraftSchema } from '../../compliance/requirement.js';
import {
  gateKindSchema,
  gateReasonSchema,
  recommendationSchema,
  verdictSchema,
} from '../../enums/compliance.js';
import { radarCodeSchema, radarScopeSchema } from '../../enums/radar.js';
import { idSchema, isoDateTimeSchema } from '../common.js';
import { radarFindingSchema } from '../tenders/radar.js';

const countSchema = z.number().int().nonnegative();

/**
 * A risk-radar signal the card lists (docs/RADAR.md): a question to put to
 * the buyer before bidding, never a finding of wrongdoing. Only high and
 * medium signals are listed; the radar block shows the rest.
 */
export const decisionRadarSignalSchema = z.object({
  code: radarCodeSchema,
  scope: radarScopeSchema,
  severity: z.enum(['high', 'medium']),
  /** The check's most serious finding, without its quotes (the radar block has them); null when it recorded none. */
  finding: radarFindingSchema.omit({ evidence: true }).nullable(),
  findings: countSchema,
});
export type DecisionRadarSignal = z.infer<typeof decisionRadarSignalSchema>;

/**
 * What the radar says about the tender, under the current rules only.
 * `unsupported`: the radar covers World Bank notices only; `pending`: not
 * computed under the current rules yet. Neither is "no risk", and the card
 * says so.
 */
export const decisionRadarSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('unsupported') }),
  z.object({ state: z.literal('pending') }),
  z.object({
    state: z.literal('ready'),
    computedAt: isoDateTimeSchema,
    /** High first, then medium; each one a question for the buyer. */
    signals: z.array(decisionRadarSignalSchema).max(40),
    /** Low and context signals, left to the radar block. */
    minorSignals: countSchema,
    /** Checks whose data was missing: never counted as clean. */
    notChecked: countSchema,
    /**
     * The buyer's record and the project's health are not computed under the
     * current rules yet: missing, not clean. Absent (an older API) means false.
     */
    projectPending: z.boolean().optional(),
    /** These signals are why the advice is to ask before submitting rather than to submit. */
    holdsSubmit: z.boolean(),
  }),
]);
export type DecisionRadar = z.infer<typeof decisionRadarSchema>;

/** One system gate: the notice and the profile read by code, never by a model. */
export const gateSchema = z.object({
  kind: gateKindSchema,
  verdict: verdictSchema,
  reason: gateReasonSchema,
  /** The fact it rests on (a country, a system, languages), as stored; null when none. */
  detail: z.string().max(200).nullable(),
});
export type Gate = z.infer<typeof gateSchema>;

/** Criteria of one tier by verdict; the coverage line of the card is `satisfied / total`. */
export const tierCountsSchema = z.object({
  satisfied: countSchema,
  failed: countSchema,
  unknown: countSchema,
  total: countSchema,
});
export type TierCounts = z.infer<typeof tierCountsSchema>;

/**
 * The decision card (M3 §4): gates, the coverage of the minimum criteria, the
 * gaps and what to do. Coverage, never a chance of winning — the shortlist
 * ranks firms whose profiles nobody here can see.
 */
export const decisionCardSchema = z.object({
  gates: z.array(gateSchema),
  /** Criteria the tender itself makes gates (debarment, nationality). */
  gateCriteria: tierCountsSchema,
  /** Pass/fail shortlisting thresholds; criteria with no tier count here when mandatory. */
  minimum: tierCountsSchema,
  /** Criteria that earn points and exclude nobody. */
  graded: tierCountsSchema,
  recommendation: recommendationSchema,
  /** Requirements that fail a gate or a minimum: what keeps the firm out. */
  gaps: z.array(idSchema).max(100),
  /** Requirements met by claims alone: a document would settle them. */
  needsEvidence: z.array(idSchema).max(100),
  /** Requirements the tender's wording leaves open: ask the client. */
  needsClarification: z.array(idSchema).max(100),
  /** The selection's own rules (JV, one EOI, languages), when the tender states any. */
  tenderRules: tenderRulesDraftSchema.nullable(),
  /**
   * The risk radar's current results. Null when they could not be read;
   * optional so a client parses a card from an API released before the field
   * (absent = null). Either way the card says the radar was not read.
   */
  radar: decisionRadarSchema.nullable().optional(),
});
export type DecisionCard = z.infer<typeof decisionCardSchema>;
