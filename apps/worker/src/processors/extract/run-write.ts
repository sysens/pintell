import type {
  ExtractionLayer,
  ExtractionRunStatus,
  JsonObject,
  TenderRulesDraft,
} from '@pintell/contracts';
import type { GroundingVerdict } from '@pintell/domain/compliance';

import { type ExtractedRows, extractedRows } from './extracted-rows.js';
import type { PipelineResult } from './pipeline.js';
import {
  chooseSummary,
  chooseTenderRules,
  lowestConfidence,
  type SummaryWrite,
  summaryWrite,
} from './readings.js';

export {
  type CriterionWrite,
  type ExpertWrite,
  type ExtractedRows,
  extractedRows,
  NO_ROWS,
  type OtherKeyWrite,
  type RequiredDocumentWrite,
  type RequirementWrite,
} from './extracted-rows.js';

/**
 * Which earlier rows a run replaces. Public rows are replaced per layer —
 * only for layers this run completed cleanly, so a failed L2 never erases a
 * good earlier L2. A private upload's rows are replaced per document.
 * Declarations and review decisions are keyed by criterion, not by row, so
 * a replacement never takes them with it.
 */
export type RowScope =
  | { readonly kind: 'public'; readonly replaceLayers: readonly ExtractionLayer[] }
  | { readonly kind: 'private'; readonly ownerOrganizationId: string; readonly documentId: string };

/** The finished run row. */
export interface RunFinish {
  readonly layers: readonly ExtractionLayer[];
  readonly model: string | null;
  readonly promptVersion: string | null;
  readonly status: Exclude<ExtractionRunStatus, 'running'>;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  /** numeric(12,6), as the decimal string the column takes. */
  readonly costUsd: string;
  readonly durationMs: number | null;
  readonly error: string | null;
  readonly stats: JsonObject;
  readonly finishedAt: Date;
}

/** Everything one short transaction writes when a run ends. */
export interface RunWrite {
  readonly noticeId: string;
  readonly run: RunFinish;
  readonly rows: ExtractedRows;
  readonly scope: RowScope;
  readonly summary: SummaryWrite | null;
  /** The tender's rules a public pass read, merged into what earlier passes read. */
  readonly tenderRules: TenderRulesDraft | null;
}

export type RowTarget =
  | { readonly kind: 'public' }
  | { readonly kind: 'private'; readonly ownerOrganizationId: string; readonly documentId: string };

export interface RunContext {
  readonly noticeId: string;
  readonly target: RowTarget;
  /** Role slugs present in `expert_types` now; a position naming another is stored unmapped. */
  readonly knownRoles: ReadonlySet<string>;
  readonly finishedAt: Date;
  /** Handler-specific counters merged into `stats` (reason, documents offered, …). */
  readonly stats: JsonObject;
  /** A private upload never writes the public notice summary. */
  readonly withSummary: boolean;
}

export function microToUsd(micro: number): string {
  return (Math.max(0, Math.round(micro)) / 1e6).toFixed(6);
}

/** Layers whose earlier public rows this run replaces: those it completed without an error. */
export function cleanLayers(result: PipelineResult): ExtractionLayer[] {
  return result.outcome.layers.filter((report) => report.error === null).map((r) => r.layer);
}

/**
 * What a run adds to the corpus metrics: grounding by state, and how much of
 * what verified a profile can actually decide (`evaluable`: trees naming only
 * profile fields) — the console's evaluable share is read from these.
 */
function outcomeStats(result: PipelineResult, rows: ExtractedRows): JsonObject {
  const { outcome } = result;
  const grounded = (state: GroundingVerdict) =>
    rows.requirements.filter((row) => row.grounding === state).length;
  const verified = outcome.requirements.filter((item) => item.grounding === 'verified');
  return {
    layersRequested: [...outcome.layersRequested],
    layerLabel: outcome.layerLabel,
    requirements: rows.requirements.length,
    verified: grounded('verified'),
    notFound: grounded('not_found'),
    valueMismatch: grounded('value_mismatch'),
    evaluable: verified.filter((item) => item.offVocabulary.length === 0).length,
    offVocabulary: [...new Set(verified.flatMap((item) => item.offVocabulary))].slice(0, 20),
    pendingReview: rows.requirements.filter((row) => row.reviewStatus === 'pending').length,
    otherKeys: rows.otherKeys.length,
    experts: rows.experts.length,
    expertsUnmapped: rows.experts.filter((row) => row.roleSlug === null).length,
    // Positions whose quote was cut to what the document holds; beside the grounding counts on purpose.
    expertsRequoted: outcome.requoted,
    evaluationCriteria: rows.criteria.length,
    requiredDocuments: rows.requiredDocuments.length,
    rejections: outcome.rejections.length,
    superseded: outcome.superseded,
    problems: [...outcome.problems],
    layers: outcome.layers.map((report) => ({
      layer: report.layer,
      error: report.error,
      proposals: report.proposals,
      costMicroUsd: report.usage.costMicroUsd,
      durationMs: report.usage.durationMs,
      notes: { ...report.notes },
    })),
  };
}

/** The run row and its rows for one pipeline outcome. */
export function buildRunWrite(result: PipelineResult, context: RunContext): RunWrite {
  const { outcome, readings } = result;
  const rows = extractedRows(result, context.knownRoles, context.noticeId);
  const usage = outcome.layers.map((report) => report.usage);
  const scope: RowScope =
    context.target.kind === 'public'
      ? { kind: 'public', replaceLayers: cleanLayers(result) }
      : context.target;
  const confidence = lowestConfidence(readings);
  return {
    noticeId: context.noticeId,
    run: {
      layers: outcome.layersRun.length > 0 ? outcome.layersRun : outcome.layersRequested,
      model: outcome.models.length === 0 ? null : outcome.models.join(','),
      promptVersion: outcome.promptVersions.length === 0 ? null : outcome.promptVersions.join(','),
      status: outcome.status,
      inputTokens: usage.reduce((sum, item) => sum + item.inputTokens, 0),
      outputTokens: usage.reduce((sum, item) => sum + item.outputTokens, 0),
      cacheReadTokens: readings.reduce((sum, item) => sum + item.cacheReadTokens, 0),
      cacheWriteTokens: readings.reduce((sum, item) => sum + item.cacheWriteTokens, 0),
      costUsd: microToUsd(usage.reduce((sum, item) => sum + item.costMicroUsd, 0)),
      durationMs: result.durationMs,
      error: outcome.error,
      stats: {
        ...outcomeStats(result, rows),
        replacedLayers: scope.kind === 'public' ? [...scope.replaceLayers] : [],
        // Read back by the history (`countedRun`): these layers cost the notice no attempt.
        ...(result.interrupted.length > 0 ? { interruptedLayers: [...result.interrupted] } : {}),
        extractionConfidence: confidence,
        ...context.stats,
      },
      finishedAt: context.finishedAt,
    },
    rows,
    scope,
    summary: context.withSummary ? summaryWrite(chooseSummary(readings), confidence) : null,
    // A private upload is one organization's copy: it never states the public tender's rules.
    tenderRules: context.target.kind === 'public' ? chooseTenderRules(readings) : null,
  };
}
