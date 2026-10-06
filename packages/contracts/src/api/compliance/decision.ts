import { z } from 'zod';

import { tenderRulesDraftSchema } from '../../compliance/requirement.js';
import {
  gateKindSchema,
  gateReasonSchema,
  recommendationSchema,
  verdictSchema,
} from '../../enums/compliance.js';
import { idSchema } from '../common.js';

const countSchema = z.number().int().nonnegative();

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
});
export type DecisionCard = z.infer<typeof decisionCardSchema>;
