import { REVIEW_CONFIDENCE_THRESHOLD } from '@pintell/contracts';

import type { CallMeta } from '../core/claude-call.js';
import type { AiFailure } from '../core/failure.js';
import { lostListsFailure } from './answer-envelope.js';
import type { ExtractionOutput } from './normalise.js';
import { mergeTenderRules } from './tender-rules.js';

export function emptyOutput(): ExtractionOutput {
  return {
    requirements: [],
    expertPositions: [],
    evaluationCriteria: [],
    requiredDocuments: [],
    scopeSummary: null,
    tenderRules: null,
    extractionConfidence: 1,
    needsReview: false,
    rejected: [],
    lost: [],
    excludedKeysReturned: 0,
    duplicatesDropped: 0,
  };
}

/** What one request said of a source, as `RequirementExtractor.extract` returns it. */
export type AnswerResult =
  | { ok: true; value: ExtractionOutput; meta: CallMeta }
  | ({ ok: false; meta: CallMeta | null } & AiFailure);

/** One source read by every request its answer takes. */
export interface SourceReading {
  /** What the requests that answered said, as one answer; empty when none did. */
  output: ExtractionOutput;
  /** The first request that failed, in the order they were asked; what the others read is kept. */
  failure: AiFailure | null;
  /** One entry per request the provider answered, in the order they were asked. */
  calls: CallMeta[];
  /** How many of the requests gave a usable answer. */
  answered: number;
}

/**
 * The answers to the requests of one reading as one answer. Each request
 * carries lists of its own, so the lists are laid end to end; the least
 * confident answer decides the reading's confidence, as the least confident
 * chunk decides a document's.
 *
 * A request that failed takes nothing from the ones that answered: its lists
 * stay empty and its failure is the reading's, so the caller records a
 * criterion list that was read beside a team that was not, rather than
 * discarding what was paid for. An answer that lost one of its lists (a
 * gateway's answer can) is read the same way: its other lists are kept, and
 * the lost one is the reading's failure.
 */
export function mergeAnswers(results: readonly AnswerResult[]): SourceReading {
  const output = emptyOutput();
  const calls: CallMeta[] = [];
  let failure: AiFailure | null = null;
  let answered = 0;
  for (const result of results) {
    if (result.meta !== null) {
      calls.push(result.meta);
    }
    if (!result.ok) {
      failure ??= { reason: result.reason, message: result.message };
      continue;
    }
    const { value } = result;
    failure ??= lostListsFailure(value.lost);
    output.requirements.push(...value.requirements);
    output.expertPositions.push(...value.expertPositions);
    output.evaluationCriteria.push(...value.evaluationCriteria);
    output.requiredDocuments.push(...value.requiredDocuments);
    output.scopeSummary ??= value.scopeSummary;
    output.tenderRules = mergeTenderRules([output.tenderRules, value.tenderRules]);
    output.extractionConfidence =
      answered === 0
        ? value.extractionConfidence
        : Math.min(output.extractionConfidence, value.extractionConfidence);
    output.rejected.push(...value.rejected);
    output.lost.push(...value.lost);
    output.excludedKeysReturned += value.excludedKeysReturned;
    output.duplicatesDropped += value.duplicatesDropped;
    answered += 1;
  }
  output.needsReview = answered > 0 && output.extractionConfidence < REVIEW_CONFIDENCE_THRESHOLD;
  return { output, failure, calls, answered };
}
