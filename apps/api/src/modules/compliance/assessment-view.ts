import {
  type AssessedRequirement,
  type Assessment as AssessmentView,
  type AssessmentScore,
  type AssessmentTrace,
  type DecisionCard,
  type ExcludedCounts,
  IMPORTANCE_LEVELS,
  type Locale,
  type MissingInput as MissingView,
} from '@pintell/contracts';
import {
  assessmentPayload,
  type Bid,
  type MissingInput,
  type ScorePayload,
  type TraceNode,
  traceChildren,
  traceDetail,
} from '@pintell/domain/compliance';

import type { EngineRun } from './assessment-engine.js';
import { type KeyLabels, toRequirementRow } from './requirement-view.js';
import type { StoredDeclaration } from './vendor.repository.js';
import { groupByKey } from './visible-requirements.js';

export interface AssessmentViewInput {
  readonly noticeId: string;
  readonly organizationId: string;
  readonly locale: Locale;
  /** The vocabulary's names of the keys the criteria name. */
  readonly keyLabels: KeyLabels;
  readonly run: EngineRun;
  readonly bid: Bid;
  readonly excluded: ExcludedCounts;
  readonly declarations: readonly StoredDeclaration[];
  readonly profileName: string;
  /** Gates, coverage and advice; null while nothing was extracted. */
  readonly decision: DecisionCard | null;
  /** Null for a what-if assessment. */
  readonly profileUpdatedAt: Date | null;
  readonly assessedAt: Date;
}

function traceLabel(node: TraceNode): string {
  const named = (label: string | undefined, fallback: string): string =>
    label === undefined || label.trim() === '' ? fallback : label;
  switch (node.kind) {
    case 'scalar':
    case 'requirement':
    case 'declaration':
      return named(node.label, node.key);
    case 'count':
    case 'exists':
      return named(node.label, node.entity);
    case 'all':
    case 'any':
    case 'not':
      return named(node.label, node.kind);
    case 'member':
      return named(node.name, `member ${node.member + 1}`);
  }
}

/** The engine's structured trace in the contract's shape; `detail` is the deterministic English line. */
export function toTrace(node: TraceNode): AssessmentTrace {
  return {
    label: traceLabel(node),
    verdict: node.verdict,
    detail: traceDetail(node),
    unknownReason: node.unknownReason ?? null,
    children: traceChildren(node).map(toTrace),
  };
}

function toMissing(input: MissingInput): MissingView {
  switch (input.kind) {
    case 'scalar':
      return {
        kind: 'scalar',
        key: input.key,
        label: input.label ?? input.key,
        unit: input.unit ?? null,
      };
    case 'collection':
      return { kind: 'collection', entity: input.entity, label: input.label ?? input.entity };
    case 'record_field':
      return {
        kind: 'record_field',
        entity: input.entity,
        field: input.field,
        label: input.label ?? input.field,
      };
    case 'evidence':
      return {
        kind: 'evidence',
        scope: input.scope,
        subject: input.subject,
        records: input.records,
        label: input.label ?? input.subject,
      };
  }
}

/** Joint-venture members are not named in the contract, so per-member duplicates collapse. */
export function missingInputs(inputs: readonly MissingInput[]): MissingView[] {
  const seen = new Map<string, MissingView>();
  for (const input of inputs) {
    const view = toMissing(input);
    seen.set(JSON.stringify(view), view);
  }
  return [...seen.values()];
}

function toScore(score: ScorePayload): AssessmentScore {
  return {
    score: score.score,
    ceiling: score.ceiling,
    weights: { earned: score.earned, open: score.open, lost: score.lost, total: score.total },
    byImportance: IMPORTANCE_LEVELS.map((importance) => ({
      importance,
      ...score.byImportance[importance],
    })),
  };
}

/** The stored answers, reported on the rows that now carry their criteria. */
function answeredRows(input: AssessmentViewInput): AssessmentView['declarations'] {
  const byCriterion = new Map(input.declarations.map((entry) => [entry.criterionId, entry]));
  return input.run.final.results.flatMap(({ requirement }) => {
    const stored = byCriterion.get(requirement.row.criterionId);
    return stored === undefined
      ? []
      : [
          {
            requirementId: requirement.id,
            answer: stored.answer,
            updatedAt: stored.updatedAt.toISOString(),
          },
        ];
  });
}

/**
 * The assessment as the contract ships it: every criterion with its verdict,
 * the engine's own verdict beside it, whether the vendor's answer settled it
 * or contradicts it, whether it counts at all (a row awaiting review, or one
 * that cannot apply to this bidder, is shown and not counted), the trace that
 * justifies it and — for an unknown — what would settle it. Nothing is
 * coerced: an unknown stays unknown at every level, and `hardEligibilityPass`
 * keeps its null.
 */
export function toAssessmentView(input: AssessmentViewInput): AssessmentView {
  const { final } = input.run;
  const payload = assessmentPayload(final, input.bid);
  const assessed: AssessedRequirement[] = final.results.map((entry, index) => {
    const reported = payload.requirements[index];
    const verdict = entry.result.verdict;
    return {
      ...toRequirementRow(
        entry.requirement.row,
        input.organizationId,
        input.locale,
        input.keyLabels,
      ),
      verdict,
      engineVerdict: entry.engineVerdict,
      decidedBy: entry.decidedBy,
      declaration: entry.declared,
      conflict: entry.conflict,
      standing: entry.standing,
      notApplicableReason: entry.notApplicableReason,
      unknownReason: verdict === 'unknown' ? entry.result.unknownReason : null,
      missing: verdict === 'unknown' ? missingInputs(reported?.missing ?? []) : [],
      trace: toTrace(entry.result.trace),
    };
  });
  return {
    noticeId: input.noticeId,
    status: payload.status,
    hardEligibilityPass: payload.hardEligibilityPass,
    coverage: payload.coverage,
    score: toScore(payload.score),
    counts: payload.counts,
    selfDeclared: payload.selfDeclared,
    isJointVenture: payload.isJointVenture,
    groups: groupByKey(assessed),
    decision: input.decision,
    declarations: answeredRows(input),
    excluded: input.excluded,
    profileName: input.profileName,
    profileUpdatedAt: input.profileUpdatedAt?.toISOString() ?? null,
    assessedAt: input.assessedAt.toISOString(),
  };
}
