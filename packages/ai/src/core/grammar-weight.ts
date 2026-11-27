import type { StructuredSchema } from './structured-schema.js';

/**
 * How large the API finds a structured-output schema.
 *
 * The API refuses a schema whose compiled grammar it expects to be too large
 * ("The compiled grammar is too large, which would cause performance issues"),
 * at once and before anything is billed. It publishes no measure, so this one
 * was fitted against the live API on 2026-11-20: schemas were padded with
 * plain properties until refused, and what a construct costs is how many
 * fewer of them fit beside it. `claude-opus-5` and `claude-haiku-5-5` gave the
 * same verdict for every schema tried.
 *
 * What was found, in units of one property:
 * - every property of every object costs 1, required or optional;
 * - an array costs 1.5 more, plus what its items cost;
 * - each alternative of an `anyOf` costs 0.5 more, plus what it holds (a
 *   nullable string is 2);
 * - each `$defs` entry costs 0.5 plus what it holds, once, however often it
 *   is referenced, and a `$ref` adds nothing of its own;
 * - the size of an enum, a description and the length of a name cost nothing.
 *
 * The estimate matched every synthetic schema and every section of the
 * extraction answer to within half a unit, except the requirement tree, where
 * it ran up to 1.5 high. `allOf` was not measured and is counted like `anyOf`.
 */
export function grammarWeight(schema: StructuredSchema): number {
  const definitions = Object.values(schema.$defs ?? {}).reduce(
    (sum, definition) => sum + 0.5 + content(definition),
    0,
  );
  return content(schema) + definitions;
}

/**
 * The heaviest schema the API accepted: a schema of 72 compiled and one of 73
 * was refused. A limit the provider does not publish can move, so a schema
 * that has to keep compiling stays well under it (`GRAMMAR_WEIGHT_BUDGET`).
 */
export const GRAMMAR_WEIGHT_LIMIT = 72;

/**
 * What a schema of this package may weigh: a tenth under the measured limit,
 * which covers the estimate's own error twice over.
 */
export const GRAMMAR_WEIGHT_BUDGET = 65;

/** What a schema holds beyond the property (or alternative, or definition) that carries it. */
function content(node: StructuredSchema): number {
  if (node.$ref !== undefined) {
    return 0;
  }
  const alternatives = node.anyOf ?? node.allOf;
  if (alternatives !== undefined) {
    return alternatives.reduce((sum, alternative) => sum + 0.5 + content(alternative), 0);
  }
  if (node.type === 'object') {
    return Object.values(node.properties ?? {}).reduce(
      (sum, property) => sum + 1 + content(property),
      0,
    );
  }
  if (node.type === 'array') {
    return 1.5 + (node.items === undefined ? 0 : content(node.items));
  }
  return 0;
}
