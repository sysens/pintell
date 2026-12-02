import type {
  DecisionRadar,
  DecisionRadarSignal,
  RadarFinding,
  RadarResult,
  RadarScope,
  RadarSeverity,
  TenderRadarResponse,
} from '@pintell/contracts';

/** Most serious first; within a level, the notice before its award, the buyer and the project. */
const SEVERITY_RANK: Readonly<Record<RadarSeverity, number>> = {
  high: 0,
  medium: 1,
  low: 2,
  info: 3,
};
const SCOPE_RANK: Readonly<Record<RadarScope, number>> = {
  notice: 0,
  award: 1,
  buyer: 2,
  project: 3,
};

const MAX_SIGNALS = 40;

type Listed = RadarResult & { severity: 'high' | 'medium' };

function isListed(result: RadarResult): result is Listed {
  return (
    result.outcome === 'signal' && (result.severity === 'high' || result.severity === 'medium')
  );
}

/** The finding that set the check's level: the most serious, the first of equals. */
function worstFinding(findings: readonly RadarFinding[]): Omit<RadarFinding, 'evidence'> | null {
  let worst: RadarFinding | null = null;
  for (const finding of findings) {
    if (worst === null || SEVERITY_RANK[finding.severity] < SEVERITY_RANK[worst.severity]) {
      worst = finding;
    }
  }
  return worst === null
    ? null
    : {
        kind: worst.kind,
        severity: worst.severity,
        confidence: worst.confidence,
        facts: worst.facts,
      };
}

function signalOf(result: Listed): DecisionRadarSignal {
  return {
    code: result.code,
    scope: result.scope,
    severity: result.severity,
    finding: worstFinding(result.findings),
    findings: result.findings.length,
  };
}

/**
 * The radar as the decision card reads it (docs/RADAR.md): its high and
 * medium signals as questions for the buyer, the rest counted. The response
 * already holds only results computed under the current rules (an older row
 * reads `pending`); null when it could not be read. `holdsSubmit` is set by
 * the card, which knows what the advice would have been without the radar.
 */
export function decisionRadar(response: TenderRadarResponse | null): DecisionRadar | null {
  if (response === null) {
    return null;
  }
  if (response.state !== 'ready') {
    return { state: response.state };
  }
  const listed = response.results
    .filter(isListed)
    .sort(
      (left, right) =>
        SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity] ||
        SCOPE_RANK[left.scope] - SCOPE_RANK[right.scope],
    );
  const signals = response.results.filter((result) => result.outcome === 'signal');
  return {
    state: 'ready',
    computedAt: response.computedAt,
    signals: listed.slice(0, MAX_SIGNALS).map(signalOf),
    minorSignals: signals.length - listed.length,
    notChecked: response.results.filter((result) => result.outcome === 'not_checked').length,
    projectPending: response.projectPending === true,
    holdsSubmit: false,
  };
}
