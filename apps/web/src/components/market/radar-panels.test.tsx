import type { CompanyRadar } from '@pintell/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { radarView } from '@/lib/tenders/radar-view';
import { READY_RADAR, TODAY } from '@/testing/radar-response';
import { renderWithIntl } from '@/testing/render';

import { CompanyRadarPanel } from './company-radar';
import { ProjectRadarPanel } from './project-radar';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const COMPANY: CompanyRadar = {
  sanctions: [
    {
      listed: 'Royal Dizayn Loyiha (TIN No. 300898378)',
      sanctionedBy: 'WBG cross debarment',
      country: 'Uzbekistan',
      practice: 'Coercion',
      from: '2019-07-22',
      until: null,
      activeToday: true,
      barsBankTenders: true,
      match: 'exact',
      sameCountry: true,
    },
  ],
  sanctionsCheckedAt: '2026-12-01T16:57:00.000Z',
  awards: [
    {
      noticeId: 'OP00278516',
      title: 'Procurement of water meters',
      role: 'evaluated',
      awardDate: '2024-03-12',
      severity: 'medium',
      codes: ['lowest_bid_not_awarded', 'single_bid'],
    },
  ],
  awardsChecked: 12,
};

describe('radar panels on record pages', () => {
  it('shows a company`s listing with its period, and the awards the radar flagged', () => {
    renderWithIntl(<CompanyRadarPanel radar={COMPANY} />);
    expect(screen.getByText('Listed today')).toBeTruthy();
    expect(screen.getByText(/since 22 July 2019, no end date/)).toBeTruthy();
    expect(screen.getByText('Bars World Bank tenders.')).toBeTruthy();
    expect(screen.getByText(/The radar read 12 awards of this firm; 1 was flagged/)).toBeTruthy();
    const award = screen.getByRole('link', { name: 'Procurement of water meters' });
    expect(award.getAttribute('href')?.endsWith('#radar')).toBe(true);
    expect(screen.getByText('Lower evaluated bid not awarded · Single bid')).toBeTruthy();
  });

  it('says when a company is not on the list, and when no award was read', () => {
    renderWithIntl(
      <CompanyRadarPanel radar={{ ...COMPANY, sanctions: [], awards: [], awardsChecked: 0 }} />,
    );
    expect(screen.getByText('The name is not on the list as of 1 December 2026.')).toBeTruthy();
    expect(screen.getByText(/has not read this firm’s World Bank awards yet/)).toBeTruthy();
  });

  it('shows a project`s radar, or that it has not run on the project yet', () => {
    const view = radarView(READY_RADAR, TODAY);
    if (view === null) {
      throw new Error('expected a radar');
    }
    renderWithIntl(<ProjectRadarPanel view={view} projectId="P178286" />);
    expect(screen.getByRole('heading', { name: 'Risk signals' })).toBeTruthy();
    renderWithIntl(<ProjectRadarPanel view={{ state: 'pending' }} projectId="P178286" />);
    expect(screen.getByText(/has not run on this project yet/)).toBeTruthy();
  });

  it('counts a project`s notices by level and links the high ones', () => {
    const view = radarView(
      {
        ...READY_RADAR,
        noticeLevels: {
          checked: 24,
          counts: { high: 2, medium: 3, low: 5, info: 0 },
          high: [{ id: 'OP00463901', title: 'Consultant for the PIU' }],
        },
      },
      TODAY,
    );
    if (view === null) {
      throw new Error('expected a radar');
    }
    renderWithIntl(<ProjectRadarPanel view={view} projectId="P178286" />);
    expect(screen.getByText('24 notices checked:')).toBeTruthy();
    expect(screen.getByText('14 without a signal')).toBeTruthy();
    const notice = screen.getByRole('link', { name: 'Consultant for the PIU' });
    expect(notice.getAttribute('href')?.endsWith('#radar')).toBe(true);
    const all = screen.getByRole('link', { name: 'all 2 in the list' });
    expect(all.getAttribute('href')).toMatch(/projectId=P178286/);
    expect(all.getAttribute('href')).toMatch(/radar=high/);
  });
});
