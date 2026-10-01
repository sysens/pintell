import {
  PERSONNEL_ASPECTS,
  type EvaluationCriterion,
  type EvaluationPart,
  type EvaluationScheme,
  type ExpertOrigin,
  type FactOrigin,
  type PersonnelAspect,
} from '@pintell/contracts';

/** One line of the evaluation table, placed under the line it belongs to. */
export interface EvaluationRow {
  key: string;
  label: string;
  part: EvaluationPart | null;
  /** 0 for a top-level line, 1 for a line under it, and so on. */
  depth: number;
  maxPoints: number | null;
  weightPercent: number | null;
  passThreshold: number | null;
  evidenceRequired: string | null;
  origin: FactOrigin;
}

/** A top-level line and every line beneath it, for the stacked cards on phones. */
export interface EvaluationGroup {
  row: EvaluationRow;
  children: EvaluationRow[];
}

/** How each expert's CV is weighted: one row per aspect, one column per origin. */
export interface PersonnelWeightTable {
  origins: ExpertOrigin[];
  rows: { aspect: PersonnelAspect; weights: Partial<Record<ExpertOrigin, number>> }[];
}

export interface EvaluationView {
  rows: EvaluationRow[];
  /** Points and weight of the whole evaluation: the bank's own total, else the sum of the top-level lines. */
  total: { points: number | null; weightPercent: number | null };
  /** The minimum technical score a proposal must reach. */
  passThreshold: number | null;
  personnelWeights: PersonnelWeightTable | null;
  /** Who stated the lines; two entries when form and extracted lines are mixed. */
  origins: FactOrigin[];
}

interface CriterionInput {
  label: string;
  part: EvaluationPart | null;
  group: string | null;
  maxPoints: number | null;
  weightPercent: number | null;
  passThreshold: number | null;
  evidenceRequired: string | null;
  origin: FactOrigin;
}

/** Depth of each line: a line sits under the nearest earlier line its `group` names. */
function placeRows(criteria: readonly CriterionInput[]): EvaluationRow[] {
  const rows: EvaluationRow[] = [];
  criteria.forEach((criterion, index) => {
    const parent =
      criterion.group === null ? undefined : rows.findLast((row) => row.label === criterion.group);
    const depth = criterion.group === null ? 0 : parent === undefined ? 1 : parent.depth + 1;
    rows.push({
      key: `${String(index)}-${criterion.label}`,
      label: criterion.label,
      part: criterion.part,
      depth,
      maxPoints: criterion.maxPoints,
      weightPercent: criterion.weightPercent,
      passThreshold: criterion.passThreshold,
      evidenceRequired: criterion.evidenceRequired,
      origin: criterion.origin,
    });
  });
  return rows;
}

/** The sum of one measure over the top-level lines, when every one of them states it. */
function topLevelSum(rows: readonly EvaluationRow[], pick: (row: EvaluationRow) => number | null) {
  const values = rows.filter((row) => row.depth === 0).map(pick);
  if (values.length === 0 || values.some((value) => value === null)) {
    return null;
  }
  return values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
}

function weightTable(weights: EvaluationScheme['personnelWeights']): PersonnelWeightTable | null {
  if (weights.length === 0) {
    return null;
  }
  const origins = (['international', 'national'] as const).filter((origin) =>
    weights.some((weight) => weight.origin === origin),
  );
  const rows = PERSONNEL_ASPECTS.flatMap((aspect) => {
    const matching = weights.filter((weight) => weight.aspect === aspect);
    if (matching.length === 0) {
      return [];
    }
    const cells: Partial<Record<ExpertOrigin, number>> = {};
    for (const weight of matching) {
      cells[weight.origin] = weight.weightPercent;
    }
    return [{ aspect, weights: cells }];
  });
  return { origins: [...origins], rows };
}

function view(
  criteria: readonly CriterionInput[],
  totalPoints: number | null,
  passThreshold: number | null,
  personnelWeights: PersonnelWeightTable | null,
): EvaluationView | null {
  if (criteria.length === 0 && personnelWeights === null) {
    return null;
  }
  const rows = placeRows(criteria);
  return {
    rows,
    total: {
      points: totalPoints ?? topLevelSum(rows, (row) => row.maxPoints),
      weightPercent: topLevelSum(rows, (row) => row.weightPercent),
    },
    passThreshold,
    personnelWeights,
    origins: [...new Set(rows.map((row) => row.origin))],
  };
}

/**
 * The evaluation as the page shows it. The bank's own evaluation table wins;
 * without one, the criteria read from the documents are shown, each with who
 * stated it. Null when neither says anything.
 */
export function evaluationView(
  scheme: EvaluationScheme | null,
  extracted: readonly EvaluationCriterion[],
): EvaluationView | null {
  if (scheme !== null) {
    return view(
      scheme.criteria.map((criterion) => ({ ...criterion, origin: 'source_form' as const })),
      scheme.totalPoints,
      scheme.passThreshold,
      weightTable(scheme.personnelWeights),
    );
  }
  return view(
    extracted.map((criterion) => ({
      label: criterion.criterion,
      part: criterion.part,
      group: criterion.group,
      maxPoints: criterion.maxPoints,
      weightPercent: criterion.weightPercent,
      passThreshold: criterion.passThreshold,
      evidenceRequired: criterion.evidenceRequired,
      origin: criterion.origin,
    })),
    null,
    null,
    null,
  );
}

/** Top-level lines with the lines beneath them, in table order. */
export function evaluationGroups(rows: readonly EvaluationRow[]): EvaluationGroup[] {
  const groups: EvaluationGroup[] = [];
  for (const row of rows) {
    const current = groups.at(-1);
    if (row.depth === 0 || current === undefined) {
      groups.push({ row, children: [] });
    } else {
      current.children.push(row);
    }
  }
  return groups;
}
