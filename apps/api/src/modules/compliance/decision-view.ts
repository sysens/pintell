import type { DecisionCard, OrganizationKind } from '@pintell/contracts';
import type { GateScreening } from '@pintell/domain/compliance';
import { type Bid, decisionCard, leadMember, systemGates } from '@pintell/domain/compliance';

import type { EngineRun } from './assessment-engine.js';
import type { NoticeFacts } from './requirements.repository.js';

/**
 * The decision card of the assessment (M3 §4): the system gates read against
 * the firm itself — the lead of a joint venture, whose country and accounts
 * the bank checks — and the counted criteria by tier. None before anything
 * was extracted: a card of gates alone would advise on criteria nobody read.
 */
export function decisionFor(
  run: EngineRun,
  bid: Bid,
  notice: NoticeFacts,
  bidderKind: OrganizationKind | null,
  now: Date,
  screening: GateScreening | null = null,
): DecisionCard | null {
  if (run.final.status === 'unrated') {
    return null;
  }
  const firm = leadMember(bid) ?? bid.members[0];
  const gates = systemGates({
    bank: notice.source,
    deadlineAt: notice.deadlineAt,
    now,
    capability: firm.capability,
    bidderKind,
    tenderRules: notice.tenderRules,
    screening,
  });
  const criteria = run.final.results
    .filter((entry) => entry.standing === 'counted')
    .map((entry) => ({
      id: entry.requirement.id,
      tier: entry.requirement.row.tier,
      isMandatory: entry.requirement.isMandatory,
      verdict: entry.result.verdict,
      unknownReason: entry.result.verdict === 'unknown' ? entry.result.unknownReason : null,
    }));
  return decisionCard({ gates, criteria, tenderRules: notice.tenderRules });
}
