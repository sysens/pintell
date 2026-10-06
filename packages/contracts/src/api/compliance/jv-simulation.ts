import { z } from 'zod';

import { recommendationSchema, verdictSchema } from '../../enums/compliance.js';
import { idSchema } from '../common.js';
import { tierCountsSchema } from './decision.js';

/**
 * The three readings of M3 §4.5: the firm alone, with the partner if the
 * tender adds the members' experience together, and with the partner if every
 * member must meet each threshold on its own.
 */
export const JV_SCENARIOS = ['alone', 'combined', 'each_member'] as const;
export const jvScenarioSchema = z.enum(JV_SCENARIOS);
export type JvScenario = z.infer<typeof jvScenarioSchema>;

/**
 * Which reading the tender's own rules make the answer: the one it states,
 * `pending_clarification` when it allows a JV without saying how it is
 * measured (ask the client before the deadline), `not_allowed` when it
 * forbids one.
 */
export const JV_OUTCOMES = ['applies', 'pending_clarification', 'not_allowed'] as const;
export const jvOutcomeSchema = z.enum(JV_OUTCOMES);
export type JvOutcome = z.infer<typeof jvOutcomeSchema>;

export const jvScenarioResultSchema = z.object({
  scenario: jvScenarioSchema,
  gateCriteria: tierCountsSchema,
  minimum: tierCountsSchema,
  recommendation: recommendationSchema,
  /** Every counted requirement's verdict in this reading. */
  verdicts: z.array(z.object({ requirementId: idSchema, verdict: verdictSchema })).max(500),
});
export type JvScenarioResult = z.infer<typeof jvScenarioResultSchema>;

/** `POST /v1/tenders/:id/jv-simulation` */
export const jvSimulationSchema = z.object({
  partnerId: idSchema,
  partnerName: z.string(),
  scenarios: z.array(jvScenarioResultSchema),
  outcome: jvOutcomeSchema,
  /** The reading the tender's rules point to; null until the client answers. */
  applicable: jvScenarioSchema.nullable(),
});
export type JvSimulation = z.infer<typeof jvSimulationSchema>;

export const jvSimulationBodySchema = z.object({ partnerId: z.uuid() });
export type JvSimulationBody = z.infer<typeof jvSimulationBodySchema>;
