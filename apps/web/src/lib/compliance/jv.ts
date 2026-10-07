import {
  JV_SCENARIOS,
  type JvScenario,
  type JvSimulation,
  type JvScenarioResult,
  type Verdict,
} from '@pintell/contracts';

/** One criterion whose verdict depends on how the joint venture is read. */
export interface VerdictDifference {
  requirementId: string;
  /** Null where a scenario does not list the criterion. */
  verdicts: Readonly<Record<JvScenario, Verdict | null>>;
}

/** The simulation's scenarios in reading order (alone, combined, each member). */
export function orderedScenarios(simulation: JvSimulation): JvScenarioResult[] {
  return JV_SCENARIOS.flatMap((scenario) =>
    simulation.scenarios.filter((result) => result.scenario === scenario),
  );
}

/**
 * The criteria that do not come out the same in every scenario the
 * simulation returned, in the order they are first listed: what the
 * partner, or the tender's way of counting, actually changes.
 */
export function verdictDifferences(simulation: JvSimulation): VerdictDifference[] {
  const byScenario = new Map(
    simulation.scenarios.map((result) => [
      result.scenario,
      new Map(result.verdicts.map((entry) => [entry.requirementId, entry.verdict])),
    ]),
  );
  const present = JV_SCENARIOS.filter((scenario) => byScenario.has(scenario));
  const ids = [
    ...new Set(
      simulation.scenarios.flatMap((result) => result.verdicts.map((entry) => entry.requirementId)),
    ),
  ];
  const verdictOf = (scenario: JvScenario, id: string): Verdict | null =>
    byScenario.get(scenario)?.get(id) ?? null;
  return ids.flatMap((requirementId) => {
    const verdicts = {
      alone: verdictOf('alone', requirementId),
      combined: verdictOf('combined', requirementId),
      each_member: verdictOf('each_member', requirementId),
    };
    const distinct = new Set(present.map((scenario) => verdicts[scenario]));
    return distinct.size > 1 ? [{ requirementId, verdicts }] : [];
  });
}

/**
 * Whether a scenario is the one the tender's rules point to. A tender that
 * forbids joint ventures leaves only the firm alone; one that is silent
 * leaves none until the client answers.
 */
export function isApplicable(simulation: JvSimulation, scenario: JvScenario): boolean {
  return simulation.outcome !== 'pending_clarification' && simulation.applicable === scenario;
}

/** The clarification request as plain text: subject, the tender's reference when known, body. */
export function clarificationLetter(parts: {
  subject: string;
  reference: string | null;
  body: string;
}): string {
  return [parts.subject, ...(parts.reference === null ? [] : [parts.reference]), '', parts.body]
    .join('\n')
    .concat('\n');
}
