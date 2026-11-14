import {
  EMPTY_POSITION_PROFILE,
  type ExpertDirectoryCard,
  type ExpertSearchPosition,
} from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { SearchList } from './search-list';
import { SearchPosition } from './search-position';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const EXPERT: ExpertDirectoryCard = {
  id: 'e1',
  fullName: 'Dilnoza Rahimova',
  photoUrl: null,
  briefInfo: 'Team Leader, road supervision',
  category: null,
  roles: [],
  experienceYears: 18,
  updatedAt: '2026-09-01T00:00:00.000Z',
  jobs: [],
  skills: [],
  languages: [],
  latestJob: null,
  degree: null,
  linkedinUrl: 'https://www.linkedin.com/in/dilnoza',
};

const POSITION: ExpertSearchPosition = {
  id: 'p1',
  title: 'Team Leader/Engineer’s Representative',
  count: 1,
  isMandatory: true,
  minimumQualifications: null,
  personMonths: 22.5,
  assessment: null,
  ...EMPTY_POSITION_PROFILE,
  code: 'K-1',
  isKeyExpert: true,
  isTeamLeader: true,
  maxPoints: 30,
  generalExperienceYears: 15,
  specificExperienceYears: 10,
  similarAssignments: 2,
  similarAssignmentYears: 2,
  education: 'MSc in Civil Engineering',
  languageRequirements: 'Fluent English',
  evidenceQuote: 'Position K-1: Team Leader/Engineer’s Representative [30]',
  seat: {
    id: 'cat_1',
    slug: 'team-leader-project-manager',
    name: { en: 'Team Leader / Project Manager', uz: '', ru: '' },
  },
  candidates: 137,
  matches: [
    {
      expert: EXPERT,
      score: 100,
      coverage: 0.6,
      factors: [
        { factor: 'seat', outcome: 'met' },
        { factor: 'title', outcome: 'met' },
        { factor: 'experience', outcome: 'met' },
        { factor: 'education', outcome: 'unknown' },
      ],
    },
    {
      expert: { ...EXPERT, id: 'e2', fullName: 'Adam Headline', experienceYears: null },
      score: 0,
      coverage: 0,
      factors: [
        { factor: 'seat', outcome: 'met' },
        { factor: 'title', outcome: 'unknown' },
      ],
    },
  ],
};

describe('SearchPosition', () => {
  it('shows what the document says of the position: code, points, months and requirements', () => {
    renderWithIntl(<SearchPosition position={POSITION} />);
    expect(screen.getByRole('heading', { name: POSITION.title })).toBeTruthy();
    expect(screen.getByText('K-1')).toBeTruthy();
    expect(screen.getByText('Key expert')).toBeTruthy();
    expect(screen.getByText('Team leader')).toBeTruthy();
    expect(screen.getByText('30 pts')).toBeTruthy();
    expect(screen.getByText('22.5 person-months')).toBeTruthy();
    expect(
      screen.getByText(
        '15 years in total · 10 years in the specific field · 2 similar assignments of at least 2 years each',
      ),
    ).toBeTruthy();
    expect(screen.getByText('MSc in Civil Engineering')).toBeTruthy();
    expect(screen.getByText(POSITION.evidenceQuote)).toBeTruthy();
  });

  it('lists the best-fitting experts with what was checked, and where they were searched', () => {
    renderWithIntl(<SearchPosition position={POSITION} />);
    expect(
      screen.getByText(/Searched in the category “Team Leader \/ Project Manager”/u),
    ).toBeTruthy();
    expect(screen.getByText(/137 experts considered/u)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse the category' }).getAttribute('href')).toBe(
      '/experts?category=cat_1',
    );
    const [confirmed, headline] = screen.getAllByRole('article').slice(1);
    if (confirmed === undefined || headline === undefined) {
      throw new Error('expected two matches');
    }
    expect(within(confirmed).getByRole('link', { name: 'Dilnoza Rahimova' })).toBeTruthy();
    expect(within(confirmed).getByText('Fit 100%')).toBeTruthy();
    expect(within(confirmed).getByText('Experience: meets')).toBeTruthy();
    expect(within(confirmed).getByText('Education: not stated')).toBeTruthy();
    expect(within(confirmed).getByText('18 years')).toBeTruthy();
    // Nothing of the profile could be checked: a suggestion by category, never "Fit 0%".
    expect(within(headline).getByText('By category only')).toBeTruthy();
    expect(within(headline).queryByText(/Fit/u)).toBeNull();
  });

  it('says so when the directory has no category for the position', () => {
    renderWithIntl(
      <SearchPosition
        position={{ ...POSITION, title: 'Land Surveyor', seat: null, matches: [], candidates: 0 }}
      />,
    );
    expect(screen.getByText(/no category for this position yet/u)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Browse the category' })).toBeNull();
  });
});

describe('SearchList', () => {
  it('links each search to its page with where it stands', () => {
    renderWithIntl(
      <SearchList
        searches={[
          {
            id: 'es_1',
            title: 'RFP Supervision',
            filename: 'RFP Supervision.pdf',
            state: 'ready',
            failureCode: null,
            positionsFound: 24,
            createdAt: '2026-11-14T10:00:00.000Z',
          },
          {
            id: 'es_2',
            title: 'TOR Design',
            filename: 'TOR Design.docx',
            state: 'reading',
            failureCode: null,
            positionsFound: 0,
            createdAt: '2026-11-13T10:00:00.000Z',
          },
        ]}
      />,
    );
    const ready = screen.getByRole('link', { name: /RFP Supervision/u });
    expect(ready.getAttribute('href')).toBe('/experts/searches/es_1');
    expect(within(ready).getByText(/24 positions/u)).toBeTruthy();
    expect(within(ready).getByText('Ready')).toBeTruthy();
    const reading = screen.getByRole('link', { name: /TOR Design/u });
    expect(within(reading).getByText('Reading the positions')).toBeTruthy();
    expect(within(reading).queryByText(/d+ positions/u)).toBeNull();
  });

  it('says there is nothing yet', () => {
    renderWithIntl(<SearchList searches={[]} />);
    expect(screen.getByText('No documents uploaded yet.')).toBeTruthy();
  });
});
