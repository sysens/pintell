import {
  type AmbiguityFlag,
  type AppliesTo,
  type EvaluationPart,
  type ExpressionNode,
  type ExtractionLayer,
  type Importance,
  OTHER_KEY_PREFIX,
  type PositionAssessment,
  type PositionProfile,
  positionProfileOf,
  type RequirementTier,
  type ReviewStatus,
  type ScanCheck,
} from '@pintell/contracts';
import type { AcceptedItem, GroundingVerdict } from '@pintell/domain/compliance';

import { criterionIdOf } from './criterion-id.js';
import type { PipelineResult } from './pipeline.js';
import { reviewStatusFor } from './readings.js';

/** Provenance every extracted row carries. */
interface RowBase {
  readonly layer: ExtractionLayer;
  readonly evidenceQuote: string;
  readonly sourceDocumentId: string | null;
  readonly grounding: GroundingVerdict;
  /** Set on a quote read from a transcribed scan, once its page was read a second time. */
  readonly scanCheck?: ScanCheck;
}

export interface RequirementWrite extends RowBase {
  readonly key: string;
  /** The criterion's stable identity (`criterionIdOf`). */
  readonly criterionId: string;
  readonly label: string;
  readonly labelUz: string;
  readonly labelRu: string;
  readonly expression: ExpressionNode;
  readonly appliesTo: AppliesTo;
  readonly isMandatory: boolean;
  readonly importance: Importance;
  readonly confidence: number;
  readonly reviewStatus: ReviewStatus;
  /** Null where the reading did not place the criterion. */
  readonly tier: RequirementTier | null;
  readonly ambiguityFlags: AmbiguityFlag[];
}

export interface ExpertWrite extends RowBase, PositionProfile {
  readonly title: string;
  /** Null when the taxonomy has no such role (any more). */
  readonly roleSlug: string | null;
  readonly count: number;
  readonly isMandatory: boolean;
  readonly minimumQualifications: string | null;
  readonly personMonths: number | null;
  readonly assessment: PositionAssessment | null;
}

export interface CriterionWrite extends RowBase {
  readonly criterion: string;
  readonly weightPercent: number | null;
  readonly part: EvaluationPart | null;
  readonly maxPoints: number | null;
  readonly passThreshold: number | null;
  readonly evidenceRequired: string | null;
  readonly ordinal: number;
}

export interface RequiredDocumentWrite extends RowBase {
  readonly name: string;
  readonly ordinal: number;
}

/** An `other:` key, registered in `requirement_keys` before a requirement may use it (R9). */
export interface OtherKeyWrite {
  readonly key: string;
  readonly labelEn: string;
  readonly labelUz: string;
  readonly labelRu: string;
}

export interface ExtractedRows {
  readonly otherKeys: readonly OtherKeyWrite[];
  readonly requirements: readonly RequirementWrite[];
  readonly experts: readonly ExpertWrite[];
  readonly criteria: readonly CriterionWrite[];
  readonly requiredDocuments: readonly RequiredDocumentWrite[];
}

export const NO_ROWS: ExtractedRows = {
  otherKeys: [],
  requirements: [],
  experts: [],
  criteria: [],
  requiredDocuments: [],
};

function base<T extends { readonly evidenceQuote: string }>(item: AcceptedItem<T>): RowBase {
  return {
    layer: item.layer,
    evidenceQuote: item.draft.evidenceQuote,
    sourceDocumentId: item.sourceDocumentId,
    grounding: item.grounding,
  };
}

/** Rows for one outcome, in the order the pass accepted them. */
export function extractedRows(
  result: PipelineResult,
  knownRoles: ReadonlySet<string>,
  noticeId: string,
): ExtractedRows {
  const { outcome } = result;
  const otherKeys = new Map<string, OtherKeyWrite>();
  for (const { draft } of outcome.requirements) {
    if (draft.key.startsWith(OTHER_KEY_PREFIX) && !otherKeys.has(draft.key)) {
      otherKeys.set(draft.key, {
        key: draft.key,
        labelEn: draft.label,
        labelUz: draft.labelUz,
        labelRu: draft.labelRu,
      });
    }
  }
  return {
    otherKeys: [...otherKeys.values()],
    requirements: outcome.requirements.map((item) => ({
      ...base(item),
      key: item.draft.key,
      criterionId: criterionIdOf(noticeId, item.draft.key, item.draft.expression),
      label: item.draft.label,
      labelUz: item.draft.labelUz,
      labelRu: item.draft.labelRu,
      expression: item.draft.expression,
      appliesTo: item.draft.appliesTo,
      isMandatory: item.draft.isMandatory,
      importance: item.draft.importance,
      confidence: item.draft.confidence,
      reviewStatus: reviewStatusFor(item.draft.confidence),
      tier: item.draft.tier ?? null,
      ambiguityFlags: [...(item.draft.ambiguityFlags ?? [])],
    })),
    experts: outcome.experts.map((item) => ({
      ...base(item),
      title: item.draft.title,
      roleSlug:
        item.draft.roleSlug !== null && knownRoles.has(item.draft.roleSlug)
          ? item.draft.roleSlug
          : null,
      count: item.draft.count,
      isMandatory: item.draft.isMandatory,
      minimumQualifications: item.draft.minimumQualifications,
      personMonths: item.draft.personMonths,
      assessment: item.draft.assessment,
      ...positionProfileOf(item.draft),
    })),
    criteria: outcome.evaluationCriteria.map((item, ordinal) => ({
      ...base(item),
      criterion: item.draft.criterion,
      weightPercent: item.draft.weightPercent,
      part: item.draft.part,
      maxPoints: item.draft.maxPoints,
      passThreshold: item.draft.passThreshold,
      evidenceRequired: item.draft.evidenceRequired,
      ordinal,
    })),
    requiredDocuments: outcome.requiredDocuments.map((item, ordinal) => ({
      ...base(item),
      name: item.draft.name,
      ordinal,
    })),
  };
}
