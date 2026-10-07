import type { Gate, GateKind, Verdict } from '@pintell/contracts';

/** How a gate reads across the members of a joint venture. */
const EVERY_MEMBER: ReadonlySet<GateKind> = new Set(['eligibility', 'registration', 'debarment']);
const ANY_MEMBER: ReadonlySet<GateKind> = new Set(['language']);

const WORST_FIRST: readonly Verdict[] = ['failed', 'unknown', 'satisfied'];
const BEST_FIRST: readonly Verdict[] = ['satisfied', 'unknown', 'failed'];

function pick(gates: readonly Gate[], order: readonly Verdict[]): Gate | undefined {
  for (const verdict of order) {
    const found = gates.find((gate) => gate.verdict === verdict);
    if (found !== undefined) {
      return found;
    }
  }
  return gates[0];
}

/**
 * The gates of a joint venture from each member's own (M3 §4): every member
 * must be eligible, registered and clear of debarment — a debarred partner
 * disqualifies the whole EOI — so the worst member decides; the EOI is written
 * once, so one member's language is enough; the deadline and the tender's JV
 * rule are the same for all. A gate a member does not have (an individual's
 * incorporation) is not held against the others.
 */
export function combineMemberGates(perMember: readonly (readonly Gate[])[]): Gate[] {
  const [first = []] = perMember;
  const kinds = [...new Set(perMember.flatMap((gates) => gates.map((gate) => gate.kind)))];
  return kinds.flatMap((kind) => {
    const gates = perMember.flatMap((member) => member.filter((gate) => gate.kind === kind));
    const chosen = EVERY_MEMBER.has(kind)
      ? pick(gates, WORST_FIRST)
      : ANY_MEMBER.has(kind)
        ? pick(gates, BEST_FIRST)
        : (first.find((gate) => gate.kind === kind) ?? gates[0]);
    return chosen === undefined ? [] : [chosen];
  });
}
