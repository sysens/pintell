import type { ContactGroup, ProjectSummary } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { ProjectCard } from './project-card';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const PROJECT: ProjectSummary = {
  id: '58353-001',
  source: 'adb',
  name: 'Climate-Resilient Livelihood Development',
  description: null,
  country: 'Bangladesh',
  status: null,
  lendingInstrument: null,
  implementingAgency: null,
  teamLeads: [],
  sectors: [],
  sectorKeys: ['agriculture'],
  themes: [],
  contactEmail: 'mrana@adb.org',
  totalAmount: null,
  commitmentAmount: null,
  boardApprovalDate: null,
  closingDate: null,
  documentsCount: 0,
  projectUrl: null,
  esrs: null,
  fetchedAt: null,
};

const CONTACTS: ContactGroup[] = [
  {
    tier: 'notice',
    contacts: [
      {
        name: 'Md. Sohel Rana',
        role: null,
        organization: 'Asian Development Bank',
        email: 'mrana@adb.org',
        alternateEmails: [],
        phone: null,
        address: null,
        country: null,
        website: null,
        purpose: null,
        context: null,
        origin: 'notice_fields',
        sameAsPrimary: false,
        emailSource: null,
        confidence: 0.9,
        teamLeadSlug: null,
        links: [],
      },
    ],
  },
];

function renderCard(contacts: ContactGroup[]) {
  return renderWithIntl(
    <ProjectCard
      project={PROJECT}
      projectId={PROJECT.id}
      detail={null}
      contacts={contacts}
      currentTenderId="ADB-CSRN-122858"
      viewer="member"
    />,
  );
}

describe('ProjectCard', () => {
  it('names the project officer when the tender’s contacts give the address a name', () => {
    renderCard(CONTACTS);
    expect(screen.getByText('Project officer')).toBeTruthy();
    expect(screen.getByText('Md. Sohel Rana')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'mrana@adb.org' }).getAttribute('href')).toBe(
      'mailto:mrana@adb.org',
    );
  });

  it('labels a bare address as the officer’s e-mail rather than as a person', () => {
    renderCard([]);
    expect(screen.getByText('Project officer e-mail')).toBeTruthy();
    expect(screen.queryByText('Project officer')).toBeNull();
  });
});
