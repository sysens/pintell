import type { ActiveOrganization, RecommendationItem, VendorProfile } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import type { DashboardData } from './dashboard-data';
import { DashboardView } from './dashboard-view';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const ORGANIZATION: ActiveOrganization = {
  id: 'org_1',
  name: 'Samarkand Roads LLC',
  slug: null,
  status: 'confirmed',
  plan: 'standard',
  role: 'admin',
  kind: 'contractor',
  createdAt: '2026-09-01T08:00:00.000Z',
};

const PROFILE: VendorProfile = {
  organizationId: 'org_1',
  name: 'Samarkand Roads LLC',
  kind: 'contractor',
  country: 'Uzbekistan',
  sectors: ['construction'],
  countries: ['Uzbekistan'],
  capability: { scalars: {}, collections: {} },
  updatedAt: '2026-09-20T08:00:00.000Z',
};

const RECOMMENDATION: RecommendationItem = {
  id: 'OP00000009',
  source: 'adb',
  funderName: null,
  provenance: 'feed',
  noticeType: 'Invitation for Bids',
  stage: 'open',
  kind: 'current',
  title: 'Individual Consultant: Water Sector Specialist',
  countries: ['Uzbekistan'],
  projectId: null,
  projectName: null,
  referenceNo: null,
  procurementMethodCode: null,
  procurementMethodName: null,
  category: 'consulting',
  subcategory: null,
  audience: 'individual',
  sectors: [],
  publishedOn: '2026-09-25',
  regionLabel: null,
  plannedOpeningOn: null,
  deadline: null,
  projectAmount: null,
  budget: null,
  hasDocuments: false,
  sourceUrl: null,
  matchScore: 82,
  hardEligibilityPass: null,
};

function data(overrides: Partial<DashboardData>): DashboardData {
  return {
    accountType: 'company',
    organization: ORGANIZATION,
    personName: 'Aziz Rakhimov',
    profile: PROFILE,
    recommendations: [RECOMMENDATION],
    savedSearches: [],
    unreadNotifications: 3,
    memberCount: 4,
    ...overrides,
  };
}

function render(overrides: Partial<DashboardData>) {
  return renderWithIntl(
    <DashboardView data={data(overrides)} locale="en" timeZone="Asia/Tashkent" />,
  );
}

describe('DashboardView', () => {
  it('shows a company its organization, members and company profile', () => {
    render({});
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Samarkand Roads LLC');
    expect(screen.getByText('Company', { selector: 'span' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Company profile' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Members' })).toBeTruthy();
    expect(screen.getByText('4 members')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open the company profile' }).getAttribute('href'),
    ).toBe('/profile');
    expect(screen.getByRole('heading', { name: 'Recommended tenders' })).toBeTruthy();
    expect(screen.getByText('3 unread')).toBeTruthy();
  });

  it('shows an expert their own name, expert profile and individual assignments, no members', () => {
    render({
      accountType: 'expert',
      organization: { ...ORGANIZATION, name: 'D. Karimova', kind: 'individual' },
      personName: 'Dilnoza Karimova',
      profile: { ...PROFILE, kind: 'individual', updatedAt: null },
      memberCount: null,
    });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Dilnoza Karimova');
    expect(screen.getByRole('heading', { name: 'Expert profile' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Members' })).toBeNull();
    const assignments = screen.getByRole('region', {
      name: 'Assignments for individual consultants',
    });
    expect(
      within(assignments).getByRole('link', { name: RECOMMENDATION.title }).getAttribute('href'),
    ).toBe('/tenders/OP00000009/individual-consultant-water-sector-specialist');
    expect(within(assignments).getByText('Match 82 of 100')).toBeTruthy();
    expect(
      within(assignments).getByRole('link', { name: 'All recommendations' }).getAttribute('href'),
    ).toBe('/recommendations?audience=individual');
    expect(screen.getByText(/Nothing is declared yet/)).toBeTruthy();
  });

  it('says what could not be loaded and still renders the rest', () => {
    render({
      profile: null,
      recommendations: null,
      savedSearches: null,
      unreadNotifications: null,
    });
    expect(screen.getByText('The profile could not be loaded right now.')).toBeTruthy();
    expect(screen.getByText('Recommendations could not be loaded right now.')).toBeTruthy();
    expect(screen.getByText('Saved searches could not be loaded right now.')).toBeTruthy();
    expect(screen.getByText('Notifications could not be loaded right now.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Account' })).toBeTruthy();
  });

  it('reports profile completeness as a labelled progress bar', () => {
    render({});
    const bar = screen.getByRole('progressbar', { name: 'Profile completeness' });
    // 4 basics declared out of 4 basics + 26 values + 7 collections of the M3 company profile.
    expect(bar.getAttribute('aria-valuenow')).toBe('11');
    expect(screen.getByText('11% complete')).toBeTruthy();
  });
});
