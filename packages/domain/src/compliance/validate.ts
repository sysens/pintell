import {
  evaluationCriterionDraftSchema,
  expertPositionDraftSchema,
  expressionNodeSchema,
  requiredDocumentDraftSchema,
  requirementDraftSchema,
  type EvaluationCriterionDraft,
  type ExpertPositionDraft,
  type ExpressionNode,
  type RequiredDocumentDraft,
  type RequirementDraft,
} from '@pintell/contracts';

/**
 * Boundary validation of what an extraction layer proposes.
 *
 * A layer proposes; the pipeline decides. Every proposal is re-validated here
 * against the shared schemas — L1 builds its drafts in code, and a model
 * layer's output may have been reshaped since it was parsed — so a tree the
 * engine cannot evaluate is dropped and counted at the boundary, not stored
 * and discovered later by a view that was trying to answer a bidder.
 */

export interface ValidationIssue {
  /** Dotted path into the proposal, e.g. `expression.children.0.op`. */
  readonly path: string;
  /** A Zod issue code, or `too_deep`. */
  readonly code: string;
}

export type Validation<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

/**
 * Deepest expression tree accepted. Real criteria nest two or three levels
 * ("all of: turnover, any of: …"); a deeper tree is malformed output, and an
 * unbounded one is a stack-depth hazard for every function that walks it.
 */
export const MAX_EXPRESSION_DEPTH = 8;

export function expressionDepth(node: ExpressionNode): number {
  switch (node.kind) {
    case 'scalar':
    case 'count':
    case 'exists':
      return 1;
    case 'not':
      return 1 + expressionDepth(node.child);
    case 'all':
    case 'any':
      return 1 + Math.max(0, ...node.children.map(expressionDepth));
  }
}

interface SafeParser<T> {
  safeParse(input: T):
    | { success: true; data: T }
    | {
        success: false;
        error: { issues: readonly { path: readonly PropertyKey[]; code: string }[] };
      };
}

function run<T>(schema: SafeParser<NoInfer<T>>, input: T): Validation<T> {
  const parsed = schema.safeParse(input);
  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }
  return {
    ok: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.map((part) => String(part)).join('.'),
      code: issue.code,
    })),
  };
}

function withinDepth<T>(
  result: Validation<T>,
  expression: (value: T) => ExpressionNode,
  path: string,
): Validation<T> {
  if (!result.ok || expressionDepth(expression(result.value)) <= MAX_EXPRESSION_DEPTH) {
    return result;
  }
  return { ok: false, issues: [{ path, code: 'too_deep' }] };
}

/**
 * A requirement draft as the pipeline will store it. The returned value is the
 * schema's output (currency codes upper-cased), never the input object.
 */
export function validateRequirementDraft(input: RequirementDraft): Validation<RequirementDraft> {
  return withinDepth(run(requirementDraftSchema, input), (draft) => draft.expression, 'expression');
}

/** An expression tree alone — for rows read back from storage. */
export function validateExpression(input: ExpressionNode): Validation<ExpressionNode> {
  return withinDepth(run(expressionNodeSchema, input), (node) => node, '');
}

export function validateExpertPosition(
  input: ExpertPositionDraft,
): Validation<ExpertPositionDraft> {
  return run(expertPositionDraftSchema, input);
}

export function validateEvaluationCriterion(
  input: EvaluationCriterionDraft,
): Validation<EvaluationCriterionDraft> {
  return run(evaluationCriterionDraftSchema, input);
}

export function validateRequiredDocument(
  input: RequiredDocumentDraft,
): Validation<RequiredDocumentDraft> {
  return run(requiredDocumentDraftSchema, input);
}
