import type { AmbiguityFlag, ExpressionNode, RecordFilter } from '@pintell/contracts';

/** The two value bases a contract record carries (M3 §3: never merged). */
const BASES: ReadonlySet<string> = new Set(['consulting_value', 'project_value']);
const EITHER = 'value';

function mapFilters(
  node: ExpressionNode,
  map: (filter: RecordFilter) => RecordFilter,
): ExpressionNode {
  switch (node.kind) {
    case 'scalar':
      return node;
    case 'count':
    case 'exists':
      return node.where === undefined ? node : { ...node, where: node.where.map(map) };
    case 'all':
    case 'any':
      return { ...node, children: node.children.map((child) => mapFilters(child, map)) };
    case 'not':
      return { ...node, child: mapFilters(node.child, map) };
  }
}

function filtersOn(node: ExpressionNode, field: string): boolean {
  switch (node.kind) {
    case 'scalar':
      return false;
    case 'count':
    case 'exists':
      return (node.where ?? []).some((filter) => filter.field === field);
    case 'all':
    case 'any':
      return node.children.some((child) => filtersOn(child, field));
    case 'not':
      return filtersOn(node.child, field);
  }
}

/**
 * One reading of the value basis, whichever way the model expressed it (M3 §3:
 * "value_basis maydoni majburiy"). A flagged amount is compared on `value`,
 * which the engine reads against both bases and leaves open where they
 * disagree; an amount the model left on `value` is flagged, so the reader sees
 * why. A tree naming one basis without the flag is taken as the tender says.
 */
export function settleValueBasis(
  expression: ExpressionNode,
  flags: readonly AmbiguityFlag[],
): { expression: ExpressionNode; ambiguityFlags: AmbiguityFlag[] } {
  if (flags.includes('value_basis_unclear')) {
    return {
      expression: mapFilters(expression, (filter) =>
        BASES.has(filter.field) ? { ...filter, field: EITHER } : filter,
      ),
      ambiguityFlags: [...flags],
    };
  }
  return {
    expression,
    ambiguityFlags: filtersOn(expression, EITHER) ? [...flags, 'value_basis_unclear'] : [...flags],
  };
}
