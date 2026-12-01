import type {
  RadarCode,
  RadarConfidence,
  RadarEvidence,
  RadarFact,
  RadarFinding,
  RadarFindingKind,
  RadarOutcome,
  RadarReason,
  RadarResult,
  RadarSeverity,
} from '@pintell/contracts';

import { RADAR_CATALOG } from './catalog.js';

/** Plain values a finding records, rendered by the client next to its message. */
export type Facts = Readonly<Record<string, RadarFact>>;

const SEVERITY_RANK: Readonly<Record<RadarSeverity, number>> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
};

/** The more serious of two severities. */
export function worse(left: RadarSeverity, right: RadarSeverity): RadarSeverity {
  return SEVERITY_RANK[left] <= SEVERITY_RANK[right] ? left : right;
}

export function bySeverity(
  left: { severity: RadarSeverity },
  right: { severity: RadarSeverity },
): number {
  return SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
}

export function finding(
  kind: RadarFindingKind,
  severity: RadarSeverity,
  confidence: RadarConfidence,
  facts: Facts,
  evidence: readonly RadarEvidence[],
): RadarFinding {
  return { kind, severity, confidence, facts: { ...facts }, evidence: [...evidence] };
}

function base(code: RadarCode): Pick<RadarResult, 'code' | 'scope' | 'basis'> {
  const entry = RADAR_CATALOG[code];
  return { code, scope: entry.scope, basis: entry.basis };
}

/**
 * A radar that found something. Its severity is its worst finding's, so a
 * result never claims more than the evidence under it.
 */
export function signal(
  code: RadarCode,
  findings: readonly RadarFinding[],
  checked: Facts = {},
): RadarResult {
  const sorted = [...findings].sort(bySeverity);
  const first = sorted[0];
  if (first === undefined) {
    throw new Error(`radar ${code}: a signal needs at least one finding`);
  }
  return {
    ...base(code),
    outcome: 'signal',
    severity: first.severity,
    reason: null,
    checked: { ...checked },
    findings: sorted,
  };
}

/** Checked and nothing found: says what was looked at, so "clear" is never a guess. */
export function clear(code: RadarCode, checked: Facts): RadarResult {
  return {
    ...base(code),
    outcome: 'clear',
    severity: null,
    reason: null,
    checked: { ...checked },
    findings: [],
  };
}

/** Could not be checked: the data it needs is missing. Never shown as clean. */
export function notChecked(code: RadarCode, reason: RadarReason, checked: Facts = {}): RadarResult {
  return {
    ...base(code),
    outcome: 'not_checked',
    severity: null,
    reason,
    checked: { ...checked },
    findings: [],
  };
}

/** The question does not arise for this notice (an individual consultant has no EOI minimum). */
export function notApplicable(
  code: RadarCode,
  reason: RadarReason,
  checked: Facts = {},
): RadarResult {
  return {
    ...base(code),
    outcome: 'not_applicable',
    severity: null,
    reason,
    checked: { ...checked },
    findings: [],
  };
}

export type { RadarOutcome };
