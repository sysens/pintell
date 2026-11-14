import { EMPTY_POSITION_PROFILE, tenderExpertPositionSchema } from '@pintell/contracts';
import { describe, expect, it } from 'vitest';

import { visiblePositions } from './tender-experts.service.js';

// A Request for Proposals states a position in parts: the Data Sheet gives its
// points, the Terms of Reference what the person must bring. The rows below are
// shaped like the sample RFPs (a road supervision in Moldova, a design and
// supervision assignment in Lebanon). Every row is one pass: same run, same layer.
const pass = {
  roleSlug: null,
  count: 1,
  isMandatory: true,
  minimumQualifications: null,
  personMonths: null,
  assessment: null,
  ...EMPTY_POSITION_PROFILE,
  layer: 'L3' as const,
  grounding: 'verified' as const,
  evidenceQuote: 'The team shall include the following key experts',
  sourceDocumentId: 'c0ffee00-0000-4000-8000-000000000001',
  runCreatedAt: new Date('2026-11-01T00:00:00Z'),
};

describe('a position an RFP states in parts', () => {
  it('is shown once, the Data Sheet line completed by the Terms of Reference row', () => {
    const visible = visiblePositions([
      {
        ...pass,
        id: 'sheet',
        title: 'Team Leader / Engineer’s Representative',
        code: 'K-1',
        isKeyExpert: true,
        maxPoints: 30,
        assessment: 'scored',
        evidenceQuote: 'K-1 Team Leader / Engineer’s Representative [30]',
      },
      {
        ...pass,
        id: 'tor',
        title: 'team leader / engineer’s representative',
        roleSlug: 'team-leader',
        isTeamLeader: true,
        personMonths: 22.5,
        education: 'University degree in Highway or Civil Engineering',
        generalExperienceYears: 15,
        specificExperienceYears: 10,
        similarAssignments: 2,
        similarAssignmentYears: 2,
        languageRequirements: 'Sound English; experience in the European Region',
        evidenceQuote: 'The Team Leader shall have at least 15 years of experience',
      },
    ]);
    expect(visible.positions).toHaveLength(1);
    // The first row keeps its identity and its quote; the other fills only what it left unsaid.
    expect(visible.positions[0]).toMatchObject({
      id: 'sheet',
      evidenceQuote: 'K-1 Team Leader / Engineer’s Representative [30]',
      code: 'K-1',
      isKeyExpert: true,
      maxPoints: 30,
      assessment: 'scored',
      roleSlug: 'team-leader',
      isTeamLeader: true,
      personMonths: 22.5,
      generalExperienceYears: 15,
      specificExperienceYears: 10,
      similarAssignments: 2,
      similarAssignmentYears: 2,
    });
    expect(visible.superseded).toBe(1);
    expect(tenderExpertPositionSchema.safeParse(visible.positions[0]).success).toBe(true);
  });

  it('never has a stated fact overwritten by a restatement', () => {
    const visible = visiblePositions([
      { ...pass, id: 'first', title: 'Materials Engineer', maxPoints: 20, personMonths: 18 },
      { ...pass, id: 'second', title: 'Materials Engineer', maxPoints: 25, personMonths: 12 },
    ]);
    expect(visible.positions[0]).toMatchObject({ id: 'first', maxPoints: 20, personMonths: 18 });
  });

  it('stays two positions when two team lists name the same title', () => {
    const visible = visiblePositions([
      {
        ...pass,
        id: 'design',
        title: 'Environmental Expert',
        staffGroup: 'Design',
        code: 'K-8',
        maxPoints: 3,
      },
      {
        ...pass,
        id: 'supervision',
        title: 'Environmental Expert',
        staffGroup: 'Supervision',
        code: 'K-6',
        maxPoints: 3,
        personMonths: 9,
      },
    ]);
    expect(
      visible.positions.map((position) => [position.staffGroup, position.code, position.id]),
    ).toEqual([
      ['Design', 'K-8', 'design'],
      ['Supervision', 'K-6', 'supervision'],
    ]);
    expect(visible.positions[0]?.personMonths).toBeNull();
  });

  it('is never completed from another pass: the newer reading replaces the older whole', () => {
    const visible = visiblePositions([
      { ...pass, id: 'newer', title: 'Quantity Surveyor', maxPoints: 20 },
      {
        ...pass,
        id: 'older',
        title: 'Quantity Surveyor',
        generalExperienceYears: 10,
        runCreatedAt: new Date('2026-10-01T00:00:00Z'),
      },
    ]);
    expect(visible.positions).toHaveLength(1);
    expect(visible.positions[0]).toMatchObject({
      id: 'newer',
      maxPoints: 20,
      generalExperienceYears: null,
    });
    expect(visible.superseded).toBe(1);
  });

  it('is never completed from a row whose quote was not found in the source', () => {
    const visible = visiblePositions([
      { ...pass, id: 'tor', title: 'Bridge Inspector', generalExperienceYears: 10 },
      {
        ...pass,
        id: 'unfound',
        title: 'Bridge Inspector',
        maxPoints: 20,
        grounding: 'not_found',
      },
    ]);
    expect(visible.positions).toHaveLength(1);
    expect(visible.positions[0]).toMatchObject({ generalExperienceYears: 10, maxPoints: null });
    expect(visible.notFound).toBe(1);
  });
});
