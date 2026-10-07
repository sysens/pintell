import type {
  ComparableValue,
  ExpressionNode,
  FilterValue,
  RecordFilter,
} from '@pintell/contracts';

/**
 * A criterion's identity as text: its key and what its tree tests, nothing
 * else. Labels are stripped (a model rewording "Similar contracts" is the same
 * criterion), currencies upper-cased, text values folded, and the children of
 * `all`/`any` and the filters of a count sorted — the order a layer happened
 * to write them in decides no verdict. Anything a verdict can see (a
 * threshold, an operator, a filter, a unit) changes the fingerprint.
 *
 * One function for the three places that ask "is this the same criterion":
 * the extraction ledger (one row per criterion per pass), the display rule
 * (several criteria may share a key) and the stored `criterion_id` that the
 * vendor's answers and the operator's reviews are keyed by.
 */
export function criterionFingerprint(key: string, expression: ExpressionNode): string {
  return `${key}\u{1F}${nodeForm(expression)}`;
}

function textForm(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function valueForm(value: ComparableValue): string {
  if (typeof value === 'object') {
    return `money:${value.currency.trim().toUpperCase()}:${String(value.amount)}`;
  }
  if (typeof value === 'string') {
    return `text:${JSON.stringify(textForm(value))}`;
  }
  return `${typeof value}:${String(value)}`;
}

/** Alternatives in any order are the same alternatives. */
function filterValueForm(value: FilterValue): string {
  return Array.isArray(value)
    ? `one_of:${value
        .map((code) => valueForm(code))
        .sort()
        .join('|')}`
    : valueForm(value);
}

function filtersForm(where: readonly RecordFilter[] | undefined): string {
  return (where ?? [])
    .map((filter) => `${filter.field}${filter.op}${filterValueForm(filter.value)}`)
    .sort()
    .join('&');
}

function nodeForm(node: ExpressionNode): string {
  switch (node.kind) {
    case 'scalar': {
      const unit = node.unit === undefined ? '' : `|${textForm(node.unit)}`;
      return `scalar(${node.key}${node.op}${valueForm(node.value)}${unit})`;
    }
    case 'count':
      return `count(${node.entity}${node.op}${String(node.value)}|${filtersForm(node.where)})`;
    case 'exists':
      return `exists(${node.entity}|${filtersForm(node.where)})`;
    case 'all':
    case 'any':
      return `${node.kind}(${node.children.map(nodeForm).sort().join(',')})`;
    case 'not':
      return `not(${nodeForm(node.child)})`;
  }
}
