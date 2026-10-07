import type {
  AppliesTo,
  JvOutcome,
  JvScenario,
  JvScenarioResult,
  Locale,
  TenderRulesDraft,
  TierCounts,
  VendorCapability,
} from '@pintell/contracts';
import { type Bid, bidOf, m3Rules, singleBid } from '@pintell/domain/compliance';

import { bidderContext, evaluables, runAssessment } from './assessment-engine.js';
import { type ComplianceContext, declarationMap } from './compliance-context.service.js';
import { decisionFor } from './decision-view.js';

export interface SimulatedPartner {
  readonly name: string;
  readonly capability: VendorCapability;
}

const NONE: TierCounts = { satisfied: 0, failed: 0, unknown: 0, total: 0 };

const PENDING = { outcome: 'pending_clarification', applicable: null } as const;

/**
 * Which reading the tender makes the answer. A rule it states is the answer;
 * a JV it allows without saying how it is measured is a question for the
 * client (M3 §4.5: "REOI noaniq bo'lsa, natija unknown va clarification xati").
 */
export function jvOutcome(rules: TenderRulesDraft | null): {
  readonly outcome: JvOutcome;
  readonly applicable: JvScenario | null;
} {
  if (rules?.jvAllowed === false) {
    return { outcome: 'not_allowed', applicable: 'alone' };
  }
  if (rules === null || rules.ambiguityFlags.includes('jv_application_unclear')) {
    return PENDING;
  }
  switch (rules.jvEvaluation) {
    case 'combined':
      return { outcome: 'applies', applicable: 'combined' };
    case 'each_member':
      return { outcome: 'applies', applicable: 'each_member' };
    case 'lead_only':
      // Only the lead's experience counts: the joint venture reads as the firm alone.
      return { outcome: 'applies', applicable: 'alone' };
    case null:
      return PENDING;
  }
}

/**
 * The three readings of one tender (M3 §4.5): the firm alone, and the firm
 * leading a JV with the partner, once as if the members' experience were
 * added together and once as if each member had to meet every threshold. A
 * criterion the tender itself assigns to the JV (`jv_each`…) keeps its rule;
 * only the ones read as `single` — the tender's silence — take the scenario's.
 */
export function simulateJv(
  context: ComplianceContext,
  partner: SimulatedPartner,
  locale: Locale,
  now: Date,
): JvScenarioResult[] {
  const base = evaluables(context.visible.rows, locale, context.similar);
  const declarations = declarationMap(context.declarations, context.visible.rows);
  const bidder = bidderContext(context.notice, context.vendor);
  const rules = m3Rules(context.notice.publishedOn, now, context.notice.source);
  const { vendor } = context;
  const jointVenture = bidOf([
    { name: vendor.name, capability: vendor.capability, isLead: true },
    { name: partner.name, capability: partner.capability },
  ]);
  const read = (scenario: JvScenario, bid: Bid, silent: AppliesTo): JvScenarioResult => {
    const requirements = base.map((entry) =>
      entry.appliesTo === 'single' ? { ...entry, appliesTo: silent } : entry,
    );
    const run = runAssessment(requirements, bid, declarations, context.fx, bidder, rules);
    const card = decisionFor(run, bid, context.notice, vendor.kind, now, vendor.screening);
    return {
      scenario,
      gateCriteria: card?.gateCriteria ?? NONE,
      minimum: card?.minimum ?? NONE,
      recommendation: card?.recommendation ?? 'complete_profile',
      verdicts: run.final.results
        .filter((entry) => entry.standing === 'counted')
        .map((entry) => ({ requirementId: entry.requirement.id, verdict: entry.result.verdict })),
    };
  };
  return [
    read('alone', singleBid(vendor.capability, vendor.name), 'single'),
    read('combined', jointVenture, 'jv_combined'),
    read('each_member', jointVenture, 'jv_each'),
  ];
}
