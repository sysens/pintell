import type { DecisionCard, DecisionRadar, OrganizationKind } from '@pintell/contracts';
import {
  type Bid,
  combineMemberGates,
  decisionCard,
  type GateScreening,
  leadMember,
  systemGates,
} from '@pintell/domain/compliance';

import type { EngineRun } from './assessment-engine.js';
import type { NoticeFacts } from './requirements.repository.js';

/**
 * The decision card of the assessment (M3 §4): the system gates read against
 * every member of the bid, the counted criteria by tier, and the risk radar's
 * questions for the buyer (null when it could not be read). None before anything
 * was extracted: a card of gates alone would advise on criteria nobody read.
 */
export function decisionFor(
  run: EngineRun,
  bid: Bid,
  notice: NoticeFacts,
  bidderKind: OrganizationKind | null,
  now: Date,
  screening: GateScreening | null = null,
  radar: DecisionRadar | null = null,
): DecisionCard | null {
  if (run.final.status === 'unrated') {
    return null;
  }
  const lead = leadMember(bid) ?? bid.members[0];
  // Every member of a JV is checked: a debarred or ineligible partner keeps the
  // whole EOI out. The screening is the organization's own (the lead's).
  const gates = combineMemberGates(
    bid.members.map((member) =>
      systemGates({
        bank: notice.source,
        deadlineAt: notice.deadlineAt,
        now,
        capability: member.capability,
        bidderKind,
        audience: notice.audience,
        tenderRules: notice.tenderRules,
        screening: member === lead ? screening : null,
      }),
    ),
  );
  const criteria = run.final.results
    .filter((entry) => entry.standing === 'counted')
    .map((entry) => ({
      id: entry.requirement.id,
      tier: entry.requirement.row.tier,
      isMandatory: entry.requirement.isMandatory,
      verdict: entry.result.verdict,
      unknownReason: entry.result.verdict === 'unknown' ? entry.result.unknownReason : null,
    }));
  return decisionCard({ gates, criteria, tenderRules: notice.tenderRules, radar });
}
