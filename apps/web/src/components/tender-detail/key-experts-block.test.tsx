import { EMPTY_POSITION_PROFILE, type TenderExpertPosition } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { keyExpertRows } from '@/lib/tenders/opportunity-rows';
import { ADB_OPPORTUNITY } from '@/testing/opportunity-fixtures';
import { renderWithIntl } from '@/testing/render';

import { KeyExpertsBlock } from './key-experts-block';

const read: TenderExpertPosition = {
  id: 'p',
  title: 'Surveyor',
  origin: 'extracted',
  ...EMPTY_POSITION_PROFILE,
  personMonths: null,
  minimumQualifications: null,
  assessment: null,
  roleSlug: null,
  count: 1,
  isMandatory: true,
  layer: 'L3',
  grounding: 'verified',
  evidenceQuote: 'Surveyor',
  sourceDocumentId: null,
};

/** Positions as a Request for Proposals states them: points, years, two team lists. */
const RFP_ROWS = keyExpertRows(
  [],
  [
    {
      ...read,
      id: 'k1',
      title: 'Team Leader',
      code: 'K-1',
      staffGroup: 'Supervision',
      isKeyExpert: true,
      isTeamLeader: true,
      personMonths: 22.5,
      maxPoints: 30,
      generalExperienceYears: 15,
      specificExperienceYears: 10,
      similarAssignments: 2,
      similarAssignmentYears: 2,
      education: 'University degree in Highway or Civil Engineering',
      languageRequirements: 'Sound English',
    },
    {
      ...read,
      id: 'k2',
      title: 'K-2 Materials Engineer',
      code: 'K-2',
      personMonths: 18,
      maxPoints: 20,
      generalExperienceYears: 12,
      minimumQualifications: 'Degree in Civil Engineering and 12 years of experience.',
    },
    { ...read, id: 'n1', title: 'Surveyor', isKeyExpert: false, expertOrigin: 'national' },
  ],
);

function headers(): (string | null)[] {
  const table = screen.getAllByRole('table')[0];
  if (table === undefined) {
    throw new Error('expected the key experts table');
  }
  return within(table)
    .getAllByRole('columnheader')
    .map((header) => header.textContent);
}

describe('KeyExpertsBlock', () => {
  it('adds the points and experience columns when a position states them', () => {
    renderWithIntl(<KeyExpertsBlock rows={RFP_ROWS} viewer="member" />);
    expect(headers()).toEqual([
      'Position',
      'Number',
      'Input',
      'Points',
      'Team leader',
      'Experience',
      'Minimum qualifications',
    ]);
    // Once in the table, once on the phone card.
    expect(screen.getAllByText('15 years overall')).toHaveLength(2);
    expect(screen.getAllByText('10 years in the specialty')).toHaveLength(2);
    expect(screen.getAllByText('2 similar assignments, at least 2 years on each')).toHaveLength(2);
  });

  it('adds up the points the positions can earn in the summary', () => {
    renderWithIntl(<KeyExpertsBlock rows={RFP_ROWS} viewer="member" />);
    expect(screen.getByText(/3 positions.*50 points/u)).toBeTruthy();
  });

  it('prints the code beside the title, once', () => {
    const { container } = renderWithIntl(<KeyExpertsBlock rows={RFP_ROWS} viewer="member" />);
    expect(screen.getAllByText('K-1')).toHaveLength(2);
    // The second title already starts with its code as the document writes it.
    expect(screen.queryByText('K-2')).toBeNull();
    expect(container.textContent).toContain('K-2 Materials Engineer');
  });

  it('names the team list, a non-key position and its origin under the title', () => {
    renderWithIntl(<KeyExpertsBlock rows={RFP_ROWS} viewer="member" />);
    expect(screen.getAllByText('Supervision')).toHaveLength(2);
    expect(screen.getAllByText('Non-key · National')).toHaveLength(2);
  });

  it('shows the requirement in parts where the document gives no single statement', () => {
    const { container } = renderWithIntl(<KeyExpertsBlock rows={RFP_ROWS} viewer="member" />);
    expect(container.textContent).toContain(
      'Education: University degree in Highway or Civil Engineering',
    );
    expect(container.textContent).toContain('Languages and region: Sound English');
    expect(container.textContent).toContain(
      'Degree in Civil Engineering and 12 years of experience.',
    );
  });

  it('keeps the table as it was for a tender that states none of it', () => {
    renderWithIntl(
      <KeyExpertsBlock rows={keyExpertRows(ADB_OPPORTUNITY.positions, [])} viewer="member" />,
    );
    expect(headers()).not.toContain('Points');
    expect(headers()).not.toContain('Experience');
  });
});
