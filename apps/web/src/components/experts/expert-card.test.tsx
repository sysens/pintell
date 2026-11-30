import type { ExpertDirectoryCard } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY_EXPERT_QUERY, toggleExpertValue } from '@/lib/experts/filters';
import { renderWithIntl } from '@/testing/render';

import { ExpertCard } from './expert-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const EXPERT: ExpertDirectoryCard = {
  id: 'e1',
  fullName: 'Dilnoza Rahimova',
  photoUrl: null,
  briefInfo: null,
  category: null,
  roles: [],
  experienceYears: 12,
  updatedAt: '2026-09-01T00:00:00.000Z',
  jobs: [{ id: 'job_hydro', name: 'Hydrologist' }],
  skills: Array.from({ length: 10 }, (_, index) => ({
    id: `skill_${String(index)}`,
    name: `Skill ${String(index)}`,
  })),
  languages: [{ language: { id: 'lang_en', name: 'English' }, level: 'C1', proficiency: null }],
  latestJob: {
    jobTitle: { id: 'job_hydro', name: 'Hydrologist' },
    company: { id: 'org_wb', name: 'World Bank' },
    region: null,
    ongoing: true,
  },
  degree: {
    degree: 'phd',
    fieldOfStudy: 'Hydrology',
    institution: { id: 'inst_tashkent', name: 'Tashkent University' },
  },
  linkedinUrl: 'https://www.linkedin.com/in/dilnoza',
};

describe('ExpertCard', () => {
  it('shows what a vendor checks first: current job, degree and LinkedIn', () => {
    renderWithIntl(<ExpertCard expert={EXPERT} />);
    expect(screen.getByText('Current job: Hydrologist · World Bank')).toBeTruthy();
    expect(screen.getByText('PhD, Hydrology, Tashkent University')).toBeTruthy();
    expect(screen.getByRole('link', { name: /LinkedIn profile/u }).getAttribute('href')).toBe(
      EXPERT.linkedinUrl,
    );
    expect(screen.getByText('+5 more')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('years of experience')).toBeTruthy();
  });

  it('cuts a very long job title on screen but keeps all of it in the link', () => {
    const long = 'Chief, Installation Support Requirements; Office of the Air Force Reserve';
    renderWithIntl(<ExpertCard expert={{ ...EXPERT, jobs: [{ id: 'job_long', name: long }] }} />);
    const link = screen.getByRole('link', { name: long });
    expect(link.textContent).toBe('Chief, Installation Support Requirements;…');
  });

  it('turns every job, skill and language into a filter, and a chosen one into its removal', () => {
    const query = toggleExpertValue(EMPTY_EXPERT_QUERY, 'skill', 'skill_0');
    renderWithIntl(<ExpertCard expert={EXPERT} query={query} />);
    expect(screen.getByRole('link', { name: 'Hydrologist' }).getAttribute('href')).toBe(
      '/experts?job=job_hydro&skill=skill_0',
    );
    expect(screen.getByRole('link', { name: 'English · C1' }).getAttribute('href')).toBe(
      '/experts?language=lang_en&skill=skill_0',
    );
    const chosen = screen.getByRole('link', { name: 'Skill 0' });
    expect(chosen.getAttribute('href')).toBe('/experts');
    expect(chosen.getAttribute('aria-current')).toBe('true');
  });
});
