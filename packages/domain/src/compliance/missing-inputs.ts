import { traceChildren, type TraceNode } from './trace.js';

/**
 * What the bidder has not told us — the question an `unknown` verdict asks.
 *
 * An unknown is only useful with the name of the value that would answer it.
 * The walk reads the trace rather than re-evaluating, so the question matches
 * the verdict exactly: a `jv_combined` criterion asks for the members' own
 * figures that are missing from the pooled one, because pooling is what the
 * engine did.
 *
 * Only unknown nodes are walked. A failed branch has been answered — listing
 * its inputs would read as "supply these and the verdict changes", which for
 * a failure is untrue — and under an unknown `any`, every unknown arm is
 * listed, since choosing which one to put to the bidder would be the
 * interface making a decision the engine did not make.
 */
export type MissingInput =
  /** A single value never declared. */
  | {
      readonly kind: 'scalar';
      readonly key: string;
      readonly label?: string | undefined;
      readonly unit?: string | undefined;
      readonly member?: number | undefined;
    }
  /** A whole record type never declared — not the same as declaring none. */
  | {
      readonly kind: 'collection';
      readonly entity: string;
      readonly label?: string | undefined;
      readonly member?: number | undefined;
    }
  /** Records exist but are blank in a field this requirement filters on. */
  | {
      readonly kind: 'record_field';
      readonly entity: string;
      readonly field: string;
      readonly label?: string | undefined;
      /** Set when the records belong to one member (`jv_each`, `jv_at_least_one`). */
      readonly member?: number | undefined;
    };

function perMember<T extends MissingInput>(
  members: readonly number[],
  make: (member?: number) => T,
): T[] {
  return members.length === 0 ? [make()] : members.map((member) => make(member));
}

function collect(node: TraceNode, out: MissingInput[], owner: number | undefined): void {
  if (node.verdict !== 'unknown') {
    return;
  }
  switch (node.kind) {
    case 'scalar':
      if (node.declared === null && node.combinable) {
        out.push(
          ...perMember(node.missingMembers, (member) => ({
            kind: 'scalar' as const,
            key: node.key,
            label: node.label,
            unit: node.unit,
            member,
          })),
        );
      } else if (node.declared !== null) {
        // A pooled value short of its threshold: ask the members who have not contributed.
        for (const member of node.missingMembers) {
          out.push({ kind: 'scalar', key: node.key, label: node.label, unit: node.unit, member });
        }
      }
      return;
    case 'count':
    case 'exists':
      if (node.records === null) {
        out.push(
          ...perMember(node.missingMembers, (member) => ({
            kind: 'collection' as const,
            entity: node.entity,
            label: node.label,
            member,
          })),
        );
        return;
      }
      for (const member of node.missingMembers) {
        out.push({ kind: 'collection', entity: node.entity, label: node.label, member });
      }
      for (const field of node.missingFields) {
        out.push({
          kind: 'record_field',
          entity: node.entity,
          field,
          label: node.label,
          member: owner,
        });
      }
      return;
    case 'all':
    case 'any':
    case 'not':
    case 'member':
    case 'requirement':
    case 'declaration':
      for (const child of traceChildren(node)) {
        collect(child, out, node.kind === 'member' ? node.member : owner);
      }
  }
}

function signature(input: MissingInput): string {
  switch (input.kind) {
    case 'scalar':
      return `scalar|${input.key}|${String(input.member ?? '')}`;
    case 'collection':
      return `collection|${input.entity}|${String(input.member ?? '')}`;
    case 'record_field':
      return `record_field|${input.entity}|${input.field}|${String(input.member ?? '')}`;
  }
}

/** The declarations that would let an unknown verdict be decided, in discovery order, without repeats. */
export function missingInputs(trace: TraceNode): MissingInput[] {
  const found: MissingInput[] = [];
  collect(trace, found, undefined);
  const seen = new Set<string>();
  return found.filter((input) => {
    const key = signature(input);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
