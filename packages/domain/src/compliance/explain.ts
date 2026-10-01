import type { Assessment } from './assessment.js';
import { formatValue, OPERATOR_SYMBOLS } from './format.js';
import type { FxConversion } from './money.js';
import { traceChildren, type DeclaredValue, type EvaluationMode, type TraceNode } from './trace.js';

/**
 * The trace flattened to indented English lines — a deterministic
 * explanation for logs, the operator console and the technical task's
 * `explanation` field. No model writes it: an explanation produced by a model
 * would be a second thing that can be wrong (legacy D5). Vendor-facing screens
 * render the structured trace in the reader's language instead.
 */

const MODE_TEXT: Readonly<Record<EvaluationMode, string>> = {
  single: 'single entity',
  jv_combined: 'all parties combined',
  jv_each: 'each party',
  jv_at_least_one: 'at least one party',
};

function named(label: string | undefined, fallback: string): string {
  return label === undefined || label.trim() === '' ? fallback : label;
}

function declaredText(declared: DeclaredValue | null, combinable: boolean): string {
  if (declared === null) {
    return combinable ? 'not declared' : 'not combinable';
  }
  if (declared.kind === 'single') {
    return formatValue(declared.value);
  }
  const parts = declared.money.map((money) => formatValue(money));
  if (declared.unitless !== null) {
    parts.unshift(formatValue(declared.unitless));
  }
  return parts.join(' + ');
}

function membersText(members: readonly number[]): string {
  return members.map((member) => String(member + 1)).join(', ');
}

/** The rates a comparison used, with the day each was published: "EUR→USD 1.08 (2026-09-28)". */
function conversionsText(conversions: readonly FxConversion[]): string {
  if (conversions.length === 0) {
    return '';
  }
  const rates = conversions.map(
    (item) =>
      `${item.from}→${item.to} ${String(item.rate)}${item.date === null ? '' : ` (${item.date})`}`,
  );
  return ` [at ${rates.join(', ')}]`;
}

/** One line of text for one trace node, without its children. */
export function traceDetail(node: TraceNode): string {
  switch (node.kind) {
    case 'scalar': {
      const unit = node.unit === undefined || node.unit === '' ? '' : ` ${node.unit}`;
      const head = `${named(node.label, node.key)}: ${declaredText(node.declared, node.combinable)}`;
      const line = `${head} ${OPERATOR_SYMBOLS[node.op]} ${formatValue(node.required)}${unit}${conversionsText(node.conversions)}`;
      return node.missingMembers.length > 0 && node.declared !== null
        ? `${line} (not declared by member ${membersText(node.missingMembers)})`
        : line;
    }
    case 'count':
    case 'exists': {
      const subject = named(node.label, node.entity);
      if (node.records === null) {
        return `${subject}: nothing declared`;
      }
      const line = `${subject}: ${String(node.matched)} matching ${OPERATOR_SYMBOLS[node.op]} ${String(node.required)} required${conversionsText(node.conversions)}`;
      return node.incomplete > 0
        ? `${line} (${String(node.incomplete)} record(s) missing data)`
        : line;
    }
    case 'all':
      return named(node.label, 'all of:');
    case 'any':
      return named(node.label, 'any of:');
    case 'not':
      return named(node.label, 'not:');
    case 'member':
      return named(node.name, `member ${String(node.member + 1)}`);
    case 'requirement':
      return `${named(node.label, node.key)} [${node.isMandatory ? 'mandatory' : 'preference'}, ${MODE_TEXT[node.mode]}]`;
    case 'declaration': {
      const answer = `declared by the bidder: ${node.declared}`;
      return node.label === undefined || node.label === '' ? answer : `${node.label}: ${answer}`;
    }
  }
}

/** The whole trace as indented lines: `[verdict] detail`, children two spaces deeper. */
export function traceLines(node: TraceNode, depth = 0): string[] {
  const lines = [`${'  '.repeat(depth)}[${node.verdict}] ${traceDetail(node)}`];
  for (const child of traceChildren(node)) {
    lines.push(...traceLines(child, depth + 1));
  }
  return lines;
}

/** What blocks the bid and what is still open, one requirement per line. */
export function explainAssessment(assessment: Assessment): string[] {
  const lines: string[] = [];
  if (assessment.blockers.length > 0) {
    lines.push(
      'Blocked by:',
      ...assessment.blockers.map((entry) => `  - ${traceDetail(entry.result.trace)}`),
    );
  }
  if (assessment.unknowns.length > 0) {
    lines.push(
      'Not yet established:',
      ...assessment.unknowns.map((entry) => `  - ${traceDetail(entry.result.trace)}`),
    );
  }
  // A failed preference stops nobody bidding, but it is not "satisfied" either.
  const unmet = assessment.results.filter(
    (entry) => entry.result.verdict === 'failed' && !entry.requirement.isMandatory,
  );
  if (unmet.length > 0) {
    lines.push(
      'Preferences not met:',
      ...unmet.map((entry) => `  - ${traceDetail(entry.result.trace)}`),
    );
  }
  if (lines.length === 0) {
    lines.push(
      assessment.results.length === 0
        ? 'No requirements have been extracted for this tender.'
        : 'All extracted requirements are satisfied.',
    );
  }
  return lines;
}
