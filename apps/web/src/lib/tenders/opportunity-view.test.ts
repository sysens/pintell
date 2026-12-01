import {
  EMPTY_POSITION_PROFILE,
  tenderPreviewSchema,
  type TenderExpertPosition,
} from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import {
  ADB_OPPORTUNITY,
  adbTender,
  requirementRow,
  requirementsOf,
} from '@/testing/opportunity-fixtures';

import { evaluationView } from './evaluation-view';
import type { MemberPanels } from './member-panels';
import { costView, keyExpertRows, totalPositionPoints } from './opportunity-rows';
import { opportunityView } from './opportunity-view';

const TODAY = '2026-09-25';
const NO_PANELS: MemberPanels = {
  requirements: null,
  summary: null,
  experts: null,
  documents: null,
  project: null,
  radar: null,
};

describe('opportunityView', () => {
  it('finds every block the ADB form fills', () => {
    const view = opportunityView(adbTender(), NO_PANELS, 'member', TODAY);
    expect([...view.present].sort()).toEqual(
      [
        'cost-estimate',
        'evaluation',
        'key-experts',
        'key-facts',
        'original-notice',
        'scope',
        'submission',
        'workspace',
      ].sort(),
    );
  });

  it('leaves out every block whose data is missing, never an empty frame', () => {
    const bare = adbTender({
      opportunity: null,
      bodyHtml: '  ',
      publishedOn: null,
      deadline: null,
    });
    const view = opportunityView(bare, NO_PANELS, 'member', TODAY);
    expect([...view.present].sort()).toEqual(['key-facts', 'workspace']);
    expect(view.submission).toBeNull();
    expect(view.evaluation).toBeNull();
    expect(view.cost).toBeNull();
    expect(view.experts).toEqual([]);
  });

  it('keeps the ToR block to say that no ToR is held, and splits notice from ToR', () => {
    const rows = [requirementRow('a', 'notice', 'Similar assignments')];
    const withoutTor = opportunityView(
      adbTender(),
      { ...NO_PANELS, requirements: requirementsOf(rows, null) },
      'member',
      TODAY,
    );
    expect(withoutTor.present.has('compliance-notice')).toBe(true);
    expect(withoutTor.present.has('compliance-tor')).toBe(true);
    expect(withoutTor.compliance.tor).toEqual([]);

    const withTor = opportunityView(
      adbTender(),
      { ...NO_PANELS, requirements: requirementsOf(rows, 'document') },
      'member',
      TODAY,
    );
    expect(withTor.present.has('compliance-tor')).toBe(false);
  });

  it('says nothing about a missing ToR on a forecast that asks for nothing yet', () => {
    const forecast = adbTender({ kind: 'potential', opportunity: null });
    const view = opportunityView(
      forecast,
      { ...NO_PANELS, requirements: requirementsOf([], null) },
      'member',
      TODAY,
    );
    expect(view.present.has('compliance-tor')).toBe(false);
  });

  it('gives a visitor the scope teaser from the excerpt and no member block', () => {
    // The preview schema drops every member-only field, as the API does.
    const preview = tenderPreviewSchema.parse({ ...adbTender(), access: 'preview' });
    const view = opportunityView(preview, null, 'visitor', TODAY);
    expect(view.present.has('scope')).toBe(true);
    expect(view.present.has('original-notice')).toBe(false);
    expect(view.present.has('evaluation')).toBe(false);
  });
});

describe('evaluationView', () => {
  it('nests each line under the line its group names and totals the top level', () => {
    const view = evaluationView(ADB_OPPORTUNITY.evaluation, []);
    expect(view?.rows.map((row) => [row.label, row.depth])).toEqual([
      ['Qualifications and Experience of the Consultant', 0],
      ['Approach and Methodology', 0],
      ['Personnel (as listed in TOR)', 0],
      ['National Consultants', 1],
      ['Team Leader/Economist', 2],
    ]);
    expect(view?.total).toEqual({ points: 1000, weightPercent: 100 });
    expect(view?.passThreshold).toBe(750);
    expect(view?.origins).toEqual(['source_form']);
  });

  it('builds the CV weights as aspects by origin', () => {
    const table = evaluationView(ADB_OPPORTUNITY.evaluation, [])?.personnelWeights;
    expect(table?.origins).toEqual(['international', 'national']);
    expect(table?.rows).toEqual([
      { aspect: 'general_qualifications', weights: { international: 15, national: 15 } },
      { aspect: 'organization_experience', weights: { national: 15 } },
    ]);
  });

  it('falls back to extracted criteria, summing points only when every top line has them', () => {
    const view = evaluationView(null, [
      {
        criterion: 'Methodology',
        weightPercent: 40,
        maxPoints: null,
        part: 'approach',
        group: null,
        passThreshold: null,
        evidenceRequired: 'Work plan',
        origin: 'extracted',
        evidenceQuote: 'Methodology 40%',
        sourceDocumentId: null,
      },
    ]);
    expect(view?.total).toEqual({ points: null, weightPercent: 40 });
    expect(view?.origins).toEqual(['extracted']);
    expect(evaluationView(null, [])).toBeNull();
  });
});

describe('keyExpertRows', () => {
  const read: TenderExpertPosition = {
    id: 'p1',
    title: 'procurement  expert',
    origin: 'source_form',
    ...EMPTY_POSITION_PROFILE,
    expertOrigin: 'national',
    personMonths: 2.5,
    minimumQualifications: null,
    assessment: 'pass_fail',
    roleSlug: null,
    count: 1,
    isMandatory: true,
    layer: 'L1',
    grounding: 'verified',
    evidenceQuote: 'Procurement Expert',
    sourceDocumentId: null,
  };

  it('lists the form positions, taking how each is assessed from the matching read one', () => {
    const rows = keyExpertRows(ADB_OPPORTUNITY.positions, [read]);
    expect(rows.map((row) => [row.title, row.assessment, row.origin])).toEqual([
      ['Team Leader/Economist', null, 'source_form'],
      ['Procurement Expert', 'pass_fail', 'source_form'],
    ]);
  });

  it('lists the read positions when the bank publishes no table', () => {
    const rows = keyExpertRows([], [{ ...read, origin: 'extracted' }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.origin).toBe('extracted');
  });

  it('carries what an RFP states about a read position, and adds up the points', () => {
    const rows = keyExpertRows(
      [],
      [
        {
          ...read,
          origin: 'extracted',
          id: 'k1',
          title: 'Team Leader',
          code: 'K-1',
          staffGroup: 'Supervision',
          isKeyExpert: true,
          isTeamLeader: true,
          maxPoints: 30,
          generalExperienceYears: 15,
          specificExperienceYears: 10,
          similarAssignments: 2,
          similarAssignmentYears: 2,
        },
        { ...read, origin: 'extracted', id: 'k2', title: 'Materials Engineer', maxPoints: 20 },
        { ...read, origin: 'extracted', id: 'n1', title: 'Surveyor', isKeyExpert: false },
      ],
    );
    expect(rows[0]).toMatchObject({
      code: 'K-1',
      staffGroup: 'Supervision',
      isTeamLeader: true,
      maxPoints: 30,
      generalExperienceYears: 15,
      specificExperienceYears: 10,
      similarAssignments: 2,
      similarAssignmentYears: 2,
    });
    // A position without points of its own adds nothing; no points at all is no total.
    expect(totalPositionPoints(rows)).toBe(50);
    expect(totalPositionPoints(keyExpertRows(ADB_OPPORTUNITY.positions, []))).toBeNull();
  });
});

describe('costView', () => {
  it('splits competitive from fixed items with the bank subtotals and total', () => {
    const view = costView(ADB_OPPORTUNITY.costEstimate);
    expect(view?.sections.map((section) => [section.kind, section.subtotal])).toEqual([
      ['competitive', 177_600],
      ['fixed', 142_820],
    ]);
    expect(view?.total).toBe(320_420);
    expect(costView(null)).toBeNull();
  });
});
