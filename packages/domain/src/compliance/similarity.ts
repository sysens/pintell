import type { ExpressionNode, ProfileRecord, VendorCapability } from '@pintell/contracts';

import type { EvaluationContext } from './evaluate.js';
import { matchRecord } from './record-match.js';
import { similarityKey } from './similarity-key.js';

/** One record a reader could settle a criterion with, and where it lives. */
export interface SimilarityCandidate {
  readonly fingerprint: string;
  readonly entity: string;
  readonly record: ProfileRecord;
}

/** A judgement is a model call: callers offer at most this many unjudged records at once. */
export const MAX_SIMILARITY_CANDIDATES = 20;

type RecordLeaf = Extract<ExpressionNode, { kind: 'count' | 'exists' }>;

function recordLeaves(node: ExpressionNode): RecordLeaf[] {
  switch (node.kind) {
    case 'exists':
      return [node];
    case 'count':
      // Only a lower bound ("at least N") is helped by a similar record; under
      // "at most" or "exactly" a "similar" answer would count against the firm.
      return node.op === '>=' || node.op === '>' ? [node] : [];
    case 'all':
    case 'any':
      return node.children.flatMap(recordLeaves);
    case 'not':
      // Similar work under "not" would argue against the firm: never asked.
      return [];
    case 'scalar':
      return [];
  }
}

/**
 * The records whose every filter is met or open only on similarity — the
 * sector, the services or the description might be the work the criterion
 * asks for (M3 §4.3: "LLM faqat sektor, subsektor va xizmat turini
 * moslashtirish uchun"). The numbers, dates and roles are already decided by
 * code; only these records are worth a reader's time.
 */
export function similarityCandidates(
  expression: ExpressionNode,
  capability: VendorCapability,
  context: EvaluationContext,
): SimilarityCandidate[] {
  const plain: EvaluationContext = { ...context, similarRecords: undefined };
  const found = new Map<string, SimilarityCandidate>();
  for (const leaf of recordLeaves(expression)) {
    for (const record of capability.collections[leaf.entity] ?? []) {
      const outcome = matchRecord(record, leaf.where ?? [], plain);
      const openOnSimilarity =
        outcome.verdict === 'unknown' &&
        outcome.reasons.length > 0 &&
        outcome.reasons.every((reason) => reason === 'similarity_undecided');
      const fingerprint = similarityKey(leaf.where ?? [], record);
      if (openOnSimilarity && !found.has(fingerprint)) {
        found.set(fingerprint, { fingerprint, entity: leaf.entity, record });
      }
    }
  }
  // Every candidate: the caller drops those already judged before taking a batch,
  // so a long list is never stuck behind its first twenty "no" answers.
  return [...found.values()];
}
