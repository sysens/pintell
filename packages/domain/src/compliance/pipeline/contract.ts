import type {
  DocumentKind,
  EvaluationCriterionDraft,
  ExpertPositionDraft,
  RequiredDocumentDraft,
  RequirementDraft,
} from '@pintell/contracts';

/**
 * The contract every extraction layer answers to.
 *
 * L1, L2 and L3 read different sources with different machinery — rules over a
 * notice body, a model with a JSON schema, a chunked walk through a document —
 * and all three hand back this one shape, so nothing downstream can tell which
 * produced a row except by its `layer`. Two rules hold:
 *
 * - **A layer proposes; it never persists.** A layer that cannot reach its
 *   model, or gets a malformed answer, returns a result carrying `error` — it
 *   does not throw and does not decide what that means for the notice. The run
 *   is recorded either way, which keeps a failed L2 from erasing a good L1.
 * - **A proposal without a verbatim quote is already invalid.** The quote is
 *   what grounding searches the source for. A layer that cannot copy a
 *   sentence out of what it read returns nothing for that criterion rather
 *   than a paraphrase, which would fail grounding for the wrong reason.
 *
 * Layers that parse model output themselves should count what they dropped in
 * `notes.malformed`; the pipeline adds its own boundary rejections separately.
 */

export interface LayerProposal<T> {
  readonly draft: T;
  /** The document the quote was copied from; null for the notice body. */
  readonly sourceDocumentId: string | null;
}

/** Spend, recorded by the layer that spent it at the moment it spent it. */
export interface LayerUsage {
  /** Null for deterministic layers — the point of L1 is an answer with no model at all. */
  readonly model: string | null;
  /** Identifies the prompt, so a change in quality is attributable. */
  readonly promptVersion: string | null;
  readonly inputTokens: number;
  readonly outputTokens: number;
  /** Integer micro-dollars (10⁻⁶ USD), so totals add without float drift. */
  readonly costMicroUsd: number;
  /** Time the layer measured itself; null lets the pipeline time it. */
  readonly durationMs: number | null;
}

export interface LayerResult {
  readonly requirements: readonly LayerProposal<RequirementDraft>[];
  /** Expert positions read in the same pass; they carry no verdict. */
  readonly experts: readonly LayerProposal<ExpertPositionDraft>[];
  readonly evaluationCriteria: readonly LayerProposal<EvaluationCriterionDraft>[];
  readonly requiredDocuments: readonly LayerProposal<RequiredDocumentDraft>[];
  readonly usage: LayerUsage;
  /**
   * Set when the layer degraded. Never implies the lists are empty: a layer
   * that read three chunks and failed on the fourth keeps the three.
   */
  readonly error: string | null;
  /** Counters for the layer ablation (chunks read, proposals dropped before returning). */
  readonly notes: Readonly<Record<string, number>>;
}

/** A document a layer may read, with its extracted text. */
export interface ExtractionDocument {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly url: string;
  readonly text: string;
  /** Named as the qualification criteria: read besides `L3_MAX_DOCUMENTS` (`readingOrder`). */
  readonly qualificationCriteria?: boolean;
}

export const NO_USAGE: LayerUsage = {
  model: null,
  promptVersion: null,
  inputTokens: 0,
  outputTokens: 0,
  costMicroUsd: 0,
  durationMs: null,
};

export function layerResult(parts: Partial<LayerResult> = {}): LayerResult {
  return {
    requirements: [],
    experts: [],
    evaluationCriteria: [],
    requiredDocuments: [],
    usage: NO_USAGE,
    error: null,
    notes: {},
    ...parts,
  };
}

function sumDurations(first: number | null, second: number | null): number | null {
  if (first === null) {
    return second;
  }
  return second === null ? first : first + second;
}

/**
 * Folds another result of the *same* layer into this one — L3 over several
 * documents. Costs add; the first error wins, because the first failure is
 * the one with the useful message; numeric notes add.
 */
export function mergeLayerResults(first: LayerResult, second: LayerResult): LayerResult {
  const notes: Record<string, number> = { ...first.notes };
  for (const [name, value] of Object.entries(second.notes)) {
    notes[name] = (notes[name] ?? 0) + value;
  }
  return {
    requirements: [...first.requirements, ...second.requirements],
    experts: [...first.experts, ...second.experts],
    evaluationCriteria: [...first.evaluationCriteria, ...second.evaluationCriteria],
    requiredDocuments: [...first.requiredDocuments, ...second.requiredDocuments],
    usage: {
      model: first.usage.model ?? second.usage.model,
      promptVersion: first.usage.promptVersion ?? second.usage.promptVersion,
      inputTokens: first.usage.inputTokens + second.usage.inputTokens,
      outputTokens: first.usage.outputTokens + second.usage.outputTokens,
      costMicroUsd: first.usage.costMicroUsd + second.usage.costMicroUsd,
      durationMs: sumDurations(first.usage.durationMs, second.usage.durationMs),
    },
    error: first.error ?? second.error,
    notes,
  };
}
