import { z } from 'zod';

import { moneySchema } from '../primitives/money.js';

/**
 * The requirement expression grammar (legacy D1). A requirement is a tree, not a
 * `(key, op, value)` triple, because real criteria count filtered records inside
 * time windows ("3 similar contracts of at least USD 2M in the last 5 years").
 *
 * The same schema validates model output, JSONB rows and API payloads.
 */
export const COMPARISON_OPS = ['>=', '>', '<=', '<', '==', '!='] as const;
export const comparisonOpSchema = z.enum(COMPARISON_OPS);
export type ComparisonOp = z.infer<typeof comparisonOpSchema>;

/** A value a comparison can be made against. Booleans are never coerced to numbers. */
export const comparableValueSchema = z.union([
  z.number(),
  z.string().min(1).max(500),
  z.boolean(),
  moneySchema,
]);
export type ComparableValue = z.infer<typeof comparableValueSchema>;

/**
 * Codes a coded record field may hold any one of: "water supply or sewerage"
 * is `subsectors == ["water_supply", "sewerage"]`, one count, so a firm with
 * one project of each has two. Read with `==` (one of) or `!=` (none of).
 */
export const codeAlternativesSchema = z.array(z.string().min(1).max(64)).min(1).max(8);

/** One condition a record must meet to be counted (e.g. `completed_year >= 2020`). */
export const recordFilterSchema = z.object({
  field: z.string().min(1).max(64),
  op: comparisonOpSchema,
  value: z.union([comparableValueSchema, codeAlternativesSchema]),
});
export type FilterValue = RecordFilter['value'];
export type RecordFilter = z.infer<typeof recordFilterSchema>;

const labelSchema = z.string().max(300).optional();
const entitySchema = z.string().min(1).max(64);

export interface ScalarNode {
  kind: 'scalar';
  key: string;
  op: ComparisonOp;
  value: ComparableValue;
  /** Non-monetary unit ("years", "%"). Money carries its currency in `value`. */
  unit?: string | undefined;
  label?: string | undefined;
}

export interface CountNode {
  kind: 'count';
  entity: string;
  op: ComparisonOp;
  value: number;
  where?: RecordFilter[] | undefined;
  label?: string | undefined;
}

export interface ExistsNode {
  kind: 'exists';
  entity: string;
  where?: RecordFilter[] | undefined;
  label?: string | undefined;
}

export interface AllNode {
  kind: 'all';
  children: ExpressionNode[];
  label?: string | undefined;
}

export interface AnyNode {
  kind: 'any';
  children: ExpressionNode[];
  label?: string | undefined;
}

export interface NotNode {
  kind: 'not';
  child: ExpressionNode;
  label?: string | undefined;
}

export type ExpressionNode = ScalarNode | CountNode | ExistsNode | AllNode | AnyNode | NotNode;
export type ExpressionKind = ExpressionNode['kind'];

export const scalarNodeSchema = z.object({
  kind: z.literal('scalar'),
  key: z.string().min(1).max(64),
  op: comparisonOpSchema,
  value: comparableValueSchema,
  unit: z.string().max(32).optional(),
  label: labelSchema,
});

export const countNodeSchema = z.object({
  kind: z.literal('count'),
  entity: entitySchema,
  op: comparisonOpSchema,
  value: z.number().int().nonnegative(),
  where: z.array(recordFilterSchema).max(10).optional(),
  label: labelSchema,
});

export const existsNodeSchema = z.object({
  kind: z.literal('exists'),
  entity: entitySchema,
  where: z.array(recordFilterSchema).max(10).optional(),
  label: labelSchema,
});

export const expressionNodeSchema: z.ZodType<ExpressionNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    scalarNodeSchema,
    countNodeSchema,
    existsNodeSchema,
    z.object({
      kind: z.literal('all'),
      children: z.array(expressionNodeSchema).min(1).max(20),
      label: labelSchema,
    }),
    z.object({
      kind: z.literal('any'),
      children: z.array(expressionNodeSchema).min(1).max(20),
      label: labelSchema,
    }),
    z.object({
      kind: z.literal('not'),
      child: expressionNodeSchema,
      label: labelSchema,
    }),
  ]),
);
