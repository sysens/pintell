import type { ProfileRecord, ProfileValue, VendorCapability } from '@pintell/contracts';

import { NO_FACT_OPTIONS, scalarFact, type FactOptions } from './facts.js';
import {
  combinedDisplay,
  maxAmounts,
  sumAmounts,
  toOperand,
  type Amount,
  type Operand,
} from './operand.js';
import type { DeclaredValue } from './trace.js';

/**
 * Who is bidding — one firm, or a joint venture of several.
 *
 * A single bidder is a one-member bid, so `appliesTo` needs no separate code
 * path for the common case. The members' order is significant: traces and
 * missing inputs name members by their index in `members`.
 */
export interface BidMember {
  readonly name?: string | undefined;
  readonly capability: VendorCapability;
  readonly isLead?: boolean | undefined;
  /** Share of the joint venture, in percent. */
  readonly sharePercent?: number | null | undefined;
}

export interface Bid {
  readonly members: readonly [BidMember, ...BidMember[]];
}

export function singleBid(capability: VendorCapability, name?: string): Bid {
  return { members: [{ name, capability }] };
}

/** A bid from a member list; an empty list is a programming error. */
export function bidOf(members: readonly BidMember[]): Bid {
  const [first, ...rest] = members;
  if (first === undefined) {
    throw new RangeError('A bid needs at least one member');
  }
  return { members: [first, ...rest] };
}

export function isJointVenture(bid: Bid): boolean {
  return bid.members.length > 1;
}

export function leadMember(bid: Bid): BidMember | null {
  return bid.members.find((member) => member.isLead === true) ?? null;
}

/**
 * A plain object's own property, never one inherited from `Object.prototype`:
 * a requirement keyed `constructor` or `toString` must read as undeclared,
 * not as a function.
 */
export function ownValue<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export type ScalarLookup =
  | { readonly state: 'undeclared'; readonly missingMembers: readonly number[] }
  /** Members declared values that have no pooled meaning (yes/no, text). */
  | { readonly state: 'not_combinable'; readonly missingMembers: readonly number[] }
  | {
      readonly state: 'declared';
      readonly operand: Operand;
      readonly shown: DeclaredValue;
      /** Every contributing fact is backed by evidence (see `facts.ts`). */
      readonly verified: boolean;
      /** Non-empty only for a pooled value some members have not contributed to. */
      readonly missingMembers: readonly number[];
    };

export type CollectionLookup =
  | { readonly state: 'undeclared'; readonly missingMembers: readonly number[] }
  | {
      readonly state: 'declared';
      readonly records: readonly ProfileRecord[];
      readonly missingMembers: readonly number[];
    };

/** What an expression is evaluated against: one member, or a joint venture read as one entity. */
export interface Subject {
  scalar(key: string): ScalarLookup;
  collection(entity: string): CollectionLookup;
}

function shownValue(value: ProfileValue): DeclaredValue | null {
  return value === null ? null : { kind: 'single', value };
}

/**
 * One member on its own. `report` names the member in what is missing, which
 * matters only when the bid has several.
 */
export function memberSubject(
  bid: Bid,
  index: number,
  report: boolean,
  facts: FactOptions = NO_FACT_OPTIONS,
): Subject {
  const member = bid.members[index];
  if (member === undefined) {
    throw new RangeError(`Bid has no member ${String(index)}`);
  }
  const missing = report ? [index] : [];
  return {
    scalar(key) {
      const fact = scalarFact(member.capability, key, facts);
      const operand = toOperand(fact?.value);
      const shown = fact === null ? null : shownValue(fact.value);
      if (fact === null || operand === null || shown === null) {
        return { state: 'undeclared', missingMembers: missing };
      }
      return { state: 'declared', operand, shown, verified: fact.verified, missingMembers: [] };
    },
    collection(entity) {
      const records = ownValue(member.capability.collections, entity);
      return records === undefined
        ? { state: 'undeclared', missingMembers: missing }
        : { state: 'declared', records, missingMembers: [] };
    },
  };
}

/**
 * The joint venture read as one entity — "All Parties Combined" in the
 * standard bidding documents' qualification matrix.
 *
 * Collections concatenate: a JV's experience is its members' experience
 * pooled. Numeric scalars add, money per currency; a key where any member
 * declared something non-numeric has no combined meaning ("do you hold ISO
 * 9001") and is reported as not combinable rather than guessed at.
 *
 * The legacy engine summed only the members that had declared a value and
 * then compared the partial sum as if it were final, so a JV was told it
 * failed a turnover threshold its silent partner would have carried. Members
 * that have not declared are listed instead, and the comparison treats the
 * sum as a lower bound.
 */
/**
 * Figures a joint venture does not add up: two members of two years each are
 * not a four-year-old firm. The best member's figure stands for the JV.
 */
const NON_ADDITIVE: ReadonlySet<string> = new Set([
  'general_experience_years',
  'audited_financial_statements_years',
  'state_share_pct',
]);

export function combinedSubject(bid: Bid, facts: FactOptions = NO_FACT_OPTIONS): Subject {
  const members = bid.members;
  return {
    scalar(key) {
      const amounts: Amount[] = [];
      const missing: number[] = [];
      let others = 0;
      let verified = true;
      for (const [index, member] of members.entries()) {
        const fact = scalarFact(member.capability, key, facts);
        const operand = toOperand(fact?.value);
        if (fact === null || operand === null) {
          missing.push(index);
          continue;
        }
        verified &&= fact.verified;
        if (operand.type === 'amount') {
          amounts.push(operand.amount);
        } else {
          others += 1;
        }
      }
      if (others > 0) {
        return { state: 'not_combinable', missingMembers: missing };
      }
      if (amounts.length === 0) {
        return { state: 'undeclared', missingMembers: missing };
      }
      const total = NON_ADDITIVE.has(key) ? maxAmounts(amounts) : sumAmounts(amounts);
      return {
        state: 'declared',
        operand: { type: 'amount', amount: total },
        shown: combinedDisplay(total),
        verified,
        missingMembers: missing,
      };
    },
    collection(entity) {
      const records: ProfileRecord[] = [];
      const missing: number[] = [];
      for (const [index, member] of members.entries()) {
        const declared = ownValue(member.capability.collections, entity);
        if (declared === undefined) {
          missing.push(index);
        } else {
          records.push(...declared);
        }
      }
      return missing.length === members.length
        ? { state: 'undeclared', missingMembers: missing }
        : { state: 'declared', records, missingMembers: missing };
    },
  };
}
