import type { TenderListItem } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { LatestOpportunities } from './latest-opportunities';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const TODAY = '2026-09-27';

function item(overrides: Partial<TenderListItem>): TenderListItem {
  return {
    id: 'OP00000001',
    source: 'worldbank',
    funderName: null,
    provenance: 'feed',
    noticeType: 'Invitation for Bids',
    stage: 'open',
    kind: 'current',
    title: 'Supply of Laboratory Equipment',
    countries: ['Uzbekistan'],
    projectId: null,
    projectName: null,
    referenceNo: null,
    procurementMethodCode: null,
    procurementMethodName: null,
    category: 'supply',
    subcategory: null,
    audience: null,
    sectors: [],
    publishedOn: TODAY,
    regionLabel: null,
    plannedOpeningOn: null,
    deadline: null,
    projectAmount: null,
    budget: null,
    hasDocuments: false,
    sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP1',
    ...overrides,
  };
}

const JOB = item({
  id: 'OP00000002',
  source: 'adb',
  title: 'Individual Consultant: Procurement Specialist for the Water Supply Programme',
  countries: ['Kyrgyz Republic', 'Tajikistan'],
  category: 'consulting',
  audience: 'individual',
  publishedOn: '2026-09-25',
});

const TENDER = item({ id: 'OP00000003', publishedOn: '2026-09-26' });

function column(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

describe('LatestOpportunities', () => {
  it('shows the latest jobs and the latest tenders side by side, each with its own list', () => {
    renderWithIntl(<LatestOpportunities jobs={[JOB]} tenders={[TENDER]} today={TODAY} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
      'Find information relevant to you',
    );
    const jobs = column('Latest jobs');
    const tenders = column('Latest tenders');
    expect(within(jobs).getAllByRole('listitem')).toHaveLength(1);
    expect(within(tenders).getAllByRole('listitem')).toHaveLength(1);
  });

  it('links each row to its tender and keeps the full title for the truncated line', () => {
    renderWithIntl(<LatestOpportunities jobs={[JOB]} tenders={[TENDER]} today={TODAY} />);
    const link = within(column('Latest jobs')).getByRole('link', { name: JOB.title });
    expect(link.getAttribute('href')).toBe(
      '/tenders/OP00000002/individual-consultant-procurement-specialist-for-the-water-supply-programme',
    );
    expect(link.getAttribute('title')).toBe(JOB.title);
  });

  it('names the bank for a job and the category for a tender, with the posting age', () => {
    renderWithIntl(<LatestOpportunities jobs={[JOB]} tenders={[TENDER]} today={TODAY} />);
    const job = within(column('Latest jobs')).getByRole('listitem');
    expect(job.textContent).toContain('Kyrgyz Republic +1');
    expect(job.textContent).toContain('ADB');
    expect(within(job).getByText('2 days ago').getAttribute('datetime')).toBe('2026-09-25');
    const tender = within(column('Latest tenders')).getByRole('listitem');
    expect(tender.textContent).toContain('Uzbekistan');
    expect(tender.textContent).toContain('Supply');
    expect(within(tender).getByText('yesterday').tagName).toBe('TIME');
  });

  it('points "view all" at the job board and at the open tenders, newest first', () => {
    renderWithIntl(<LatestOpportunities jobs={[JOB]} tenders={[TENDER]} today={TODAY} />);
    const jobsLink = within(column('Latest jobs')).getByRole('link', { name: /View all/ });
    expect(jobsLink.getAttribute('href')).toContain('view=job_board');
    const tendersLink = within(column('Latest tenders')).getByRole('link', { name: /View all/ });
    expect(tendersLink.getAttribute('href')).toContain('stage=open');
    expect(tendersLink.getAttribute('href')).toContain('sort=published');
    const forecast = screen.getByRole('link', { name: /Procurement forecast/ });
    expect(forecast.getAttribute('href')).toContain('view=forecasting');
  });

  it('shows a short state for an empty list and for one that failed, keeping the other', () => {
    renderWithIntl(<LatestOpportunities jobs={[]} tenders={null} today={TODAY} />);
    const jobs = column('Latest jobs');
    expect(within(jobs).queryByRole('list')).toBeNull();
    expect(jobs.textContent).toContain('No open calls for consultants right now.');
    expect(column('Latest tenders').textContent).toContain('This list could not be loaded.');
  });

  it('dates an old posting instead of counting days', () => {
    renderWithIntl(
      <LatestOpportunities
        jobs={[{ ...JOB, publishedOn: '2026-07-01' }]}
        tenders={[{ ...TENDER, publishedOn: null }]}
        today={TODAY}
      />,
    );
    expect(within(column('Latest jobs')).getByText('1 July 2026').tagName).toBe('TIME');
    expect(within(column('Latest tenders')).getByRole('listitem').querySelector('time')).toBeNull();
  });
});
