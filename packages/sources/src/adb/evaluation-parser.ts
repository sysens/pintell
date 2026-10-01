import type { PersonnelAspect } from '@pintell/contracts';
import { z } from 'zod';

import { type HtmlDocument, textOf } from '../html/dom.js';
import { idText } from './oa-fields.js';

const rowSchema = z.object({
  /**
   * `section`: a top-level criterion ("Approach and Methodology");
   * `group`: a personnel heading ("International Consultants");
   * `item`: a line under the latest group (a position, "Team Leadership").
   */
  level: z.enum(['section', 'group', 'item']),
  label: z.string(),
  /** Maximum weight in points, as printed. */
  points: z.string(),
});

const personnelWeightSchema = z.object({
  origin: z.enum(['international', 'national']),
  aspect: z.enum([
    'general_qualifications',
    'project_experience',
    'country_experience',
    'organization_experience',
  ]),
  label: z.string(),
  percent: z.string(),
});

/** The Evaluation Criteria tab. The schema doubles as the raw-payload shape. */
export const csrnEvaluationSchema = z.object({
  rows: z.array(rowSchema),
  personnelWeights: z.array(personnelWeightSchema),
});
export type CsrnEvaluation = z.infer<typeof csrnEvaluationSchema>;
export type CsrnEvaluationRow = z.infer<typeof rowSchema>;

/** The three row kinds of `EvalSheetTable`, told apart by the ids their cells carry. */
const ROW_KINDS = [
  { level: 'section', label: 'Group1', points: 'Section' },
  { level: 'group', label: 'mstGroup3', points: 'ExpertTotal' },
  { level: 'item', label: 'mstGroup2', points: 'Criteria' },
] as const;

/** All three kinds share one index sequence, which ends at its first missing index. */
const MAX_ROWS = 200;

/**
 * The personnel sheet's maximum weights: the label is the row's first cell,
 * the percentage its own element.
 */
const PERSONNEL_WEIGHTS: readonly (readonly [
  'international' | 'national',
  PersonnelAspect,
  string,
  string,
])[] = [
  ['international', 'general_qualifications', 'mlIntlGenQual__xc_', 'mtiIntlQualR'],
  ['international', 'project_experience', 'mlIntlProjExp__xc_', 'mtiIntlProjExpR'],
  ['international', 'country_experience', 'mlCntryExp__xc_', 'mtiIntlCntryExpR'],
  ['national', 'general_qualifications', 'mlNatlGenQual__xc_', 'mtiNatlQualR'],
  ['national', 'project_experience', 'mlNatlProjExp__xc_', 'mtiNatlProjExpR'],
  ['national', 'organization_experience', 'mlOrgExp__xc_', 'mtiNatlOrgR'],
];

/** Parses the Evaluation Criteria tab, or null when the page carries no evaluation table. */
export function parseCsrnEvaluation(page: HtmlDocument): CsrnEvaluation | null {
  const rows: CsrnEvaluation['rows'] = [];
  for (let index = 0; index < MAX_ROWS; index += 1) {
    const kind = ROW_KINDS.find(
      ({ label }) => page.byId(`EvalSheetTable:${label}:${index}`) !== undefined,
    );
    if (kind === undefined) {
      break;
    }
    rows.push({
      level: kind.level,
      label: idText(page, `EvalSheetTable:${kind.label}:${index}`),
      points: idText(page, `EvalSheetTable:${kind.points}:${index}`),
    });
  }
  if (rows.length === 0) {
    return null;
  }
  const personnelWeights = PERSONNEL_WEIGHTS.flatMap(([origin, aspect, rowId, valueId]) => {
    const percent = idText(page, valueId);
    const row = page.byId(rowId);
    const label = textOf(row === undefined ? undefined : page.$(row).children('td').first()[0]);
    return percent === '' ? [] : [{ origin, aspect, label, percent }];
  });
  return { rows, personnelWeights };
}
