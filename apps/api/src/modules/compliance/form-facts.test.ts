import {
  EMPTY_POSITION_PROFILE,
  type EvaluationScheme,
  type KeyPosition,
  type TenderExpertPosition,
  tenderExpertPositionSchema,
  tenderScopeSummarySchema,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { formPositions } from '../experts/tender-experts.service.js';
import type { StoredCriterion } from './summary.repository.js';
import { formCriteria, toSummaryView } from './summary-view.js';

const SCHEME: EvaluationScheme = {
  criteria: [
    {
      label: 'Approach and Methodology',
      part: 'approach',
      group: null,
      maxPoints: 150,
      weightPercent: 15,
      passThreshold: null,
      evidenceRequired: null,
    },
    {
      label: 'Team Leadership',
      part: 'personnel',
      group: 'National Consultants',
      maxPoints: 50,
      weightPercent: 5,
      passThreshold: null,
      evidenceRequired: null,
    },
  ],
  totalPoints: 1000,
  passThreshold: 750,
  personnelWeights: [],
};

const EXTRACTED: StoredCriterion = {
  text: 'Methodology',
  weightPercent: 20,
  part: 'approach',
  maxPoints: 200,
  passThreshold: null,
  evidenceRequired: 'Work plan',
  ordinal: 0,
  evidenceQuote: 'Methodology 20%',
  sourceDocumentId: null,
  grounding: 'verified',
  ownerOrganizationId: null,
  runCreatedAt: new Date('2026-09-20T00:00:00.000Z'),
};

function summary(formEvaluation: EvaluationScheme | null) {
  return toSummaryView({
    noticeId: 'ADB-CSRN-119470',
    extraction: { state: 'done', layers: ['L2'], lastRunAt: null },
    summary: null,
    criteria: [EXTRACTED],
    documents: [],
    formEvaluation,
  });
}

describe('evaluation criteria from the bank’s form', () => {
  it('quotes each line as the form prints it — heading, line, points', () => {
    expect(formCriteria(SCHEME).map((line) => line.evidenceQuote)).toEqual([
      'Approach and Methodology: 150',
      'National Consultants / Team Leadership: 50',
    ]);
  });

  it('replaces what extraction read, labelled as the form', () => {
    const view = summary(SCHEME);
    expect(tenderScopeSummarySchema.parse(view)).toEqual(view);
    expect(view.evaluationCriteria.map((line) => [line.criterion, line.origin])).toEqual([
      ['Approach and Methodology', 'source_form'],
      ['Team Leadership', 'source_form'],
    ]);
  });

  it('keeps the extracted criteria where the bank publishes no table', () => {
    expect(summary(null).evaluationCriteria).toEqual([
      {
        criterion: 'Methodology',
        weightPercent: 20,
        maxPoints: 200,
        part: 'approach',
        group: null,
        passThreshold: null,
        evidenceRequired: 'Work plan',
        origin: 'extracted',
        evidenceQuote: 'Methodology 20%',
        sourceDocumentId: null,
      },
    ]);
  });
});

describe('expert positions from the bank’s form', () => {
  const position: KeyPosition = {
    title: 'Urban Logistics Expert (Team Leader)',
    count: 1,
    personMonths: 2.75,
    inputs: null,
    origin: 'national',
    isTeamLeader: true,
    placeOfAssignment: 'Home Office, Other',
    minimumQualifications: null,
  };
  const extracted: TenderExpertPosition = {
    id: 'pos-1',
    title: 'urban logistics expert  (team leader)',
    origin: 'extracted',
    ...EMPTY_POSITION_PROFILE,
    maxPoints: 30,
    personMonths: null,
    minimumQualifications: null,
    assessment: null,
    roleSlug: 'transport-planner',
    count: 1,
    isMandatory: true,
    layer: 'L3',
    grounding: 'verified',
    evidenceQuote: 'Urban Logistics Expert (Team Leader), 3 years',
    sourceDocumentId: null,
  };

  it('lists the form’s rows, borrowing the taxonomy role of an extracted row of the same title', () => {
    const [row] = formPositions([position], [extracted]);
    expect(row === undefined ? null : tenderExpertPositionSchema.parse(row)).toEqual(row);
    expect(row).toMatchObject({
      id: 'form-1',
      origin: 'source_form',
      expertOrigin: 'national',
      personMonths: 2.75,
      isTeamLeader: true,
      roleSlug: 'transport-planner',
      layer: 'L1',
      evidenceQuote: 'Urban Logistics Expert (Team Leader) — 2.75 PM — Home Office, Other',
      // The reading's points stay with the reading: the form states none.
      maxPoints: null,
    });
  });

  it('prints an individual’s inputs when they are not in person-months', () => {
    const [row] = formPositions(
      [{ ...position, personMonths: null, inputs: '160 Working Days' }],
      [],
    );
    expect(row).toMatchObject({ roleSlug: null, personMonths: null });
    expect(row?.evidenceQuote).toContain('160 Working Days');
  });
});
