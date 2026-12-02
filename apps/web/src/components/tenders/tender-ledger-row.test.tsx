import type { TenderListItem } from '@pintell/contracts';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { TenderLedgerRow } from './tender-ledger-row';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const TENDER: TenderListItem = {
  id: 'OP00459233',
  source: 'worldbank',
  funderName: null,
  provenance: 'feed',
  noticeType: 'Invitation for Bids',
  stage: 'open',
  kind: 'current',
  title: 'Construction of Rural Roads in Samarkand Region (Lot 2)',
  countries: ['Uzbekistan', 'Tajikistan'],
  projectId: 'P123456',
  projectName: 'Rural Roads Project',
  referenceNo: 'UZ-RRP-CW-02',
  procurementMethodCode: 'RFB',
  procurementMethodName: 'Request for Bids',
  category: 'construction',
  subcategory: null,
  audience: null,
  sectors: ['transport'],
  publishedOn: '2026-09-20',
  regionLabel: null,
  plannedOpeningOn: null,
  deadline: {
    at: '2099-10-30T12:00:00Z',
    date: '2099-10-30',
    localTime: '17:00',
    timezone: 'Asia/Tashkent',
    precision: 'exact',
  },
  projectAmount: { amount: 12_500_000, currency: 'USD' },
  budget: null,
  hasDocuments: true,
  sourceUrl: 'https://projects.worldbank.org/en/projects-operations/procurement-detail/OP00459233',
};

describe('TenderLedgerRow', () => {
  it('links the title to the canonical tender address', () => {
    renderWithIntl(<TenderLedgerRow tender={TENDER} />);
    const link = screen.getByRole('link', { name: TENDER.title });
    expect(link.getAttribute('href')).toBe(
      '/tenders/OP00459233/construction-of-rural-roads-in-samarkand-region-lot-2',
    );
  });

  it('names the bank, the notice type and the reference above the title', () => {
    const { container } = renderWithIntl(<TenderLedgerRow tender={TENDER} />);
    const text = container.textContent;
    expect(text).toContain('Invitation for Bids');
    expect(text).toContain('Ref. UZ-RRP-CW-02');
    expect(text).toContain('Rural Roads Project');
    expect(text).toContain('Posted:20 September 2026');
  });

  it('names a funder Pintell does not sync by the name the operator gave, marked by its initials', () => {
    const funderName = 'United Nations Development Programme';
    const { container } = renderWithIntl(
      <TenderLedgerRow tender={{ ...TENDER, source: 'other', funderName, provenance: 'manual' }} />,
    );
    expect(screen.getByText(funderName)).toBeTruthy();
    expect(screen.getByText('UNDP').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.textContent).not.toContain('World Bank');
  });

  it("shows a regional notice's region where a country would be, and only when none is named", () => {
    const { container } = renderWithIntl(
      <TenderLedgerRow tender={{ ...TENDER, countries: [], regionLabel: 'Regional: Pacific' }} />,
    );
    expect(container.textContent).toContain('Regional: Pacific');
    const named = renderWithIntl(
      <TenderLedgerRow tender={{ ...TENDER, regionLabel: 'Regional: Pacific' }} />,
    );
    expect(named.container.textContent).not.toContain('Regional: Pacific');
    expect(named.container.textContent).toContain('Uzbekistan');
  });

  it('leaves out the project line when it only repeats the title', () => {
    const { container } = renderWithIntl(
      <TenderLedgerRow
        tender={{
          ...TENDER,
          title: 'Uzbekistan Sustainable Heating Program',
          projectName: '  uzbekistan sustainable  heating program ',
        }}
      />,
    );
    expect(container.textContent).not.toContain('heating program');
    expect(container.textContent).not.toContain('Project:');
  });

  it('lists the key facts as labelled terms in the details column', () => {
    renderWithIntl(<TenderLedgerRow tender={TENDER} />);
    const facts = new Map(
      screen
        .getAllByRole('term')
        .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
    );
    expect(facts.get('Country')).toBe('Uzbekistan and 1 more');
    expect(facts.get('Sector')).toBe('Transport');
    expect(facts.get('Category')).toBe('Construction & works');
    expect(facts.get('Procurement method')).toBe('Request for Bids');
    expect(facts.get('Project financing')).toBe('USD 12,500,000');
  });

  it('leaves out facts the notice does not publish', () => {
    renderWithIntl(
      <TenderLedgerRow
        tender={{
          ...TENDER,
          projectAmount: null,
          procurementMethodName: null,
          procurementMethodCode: null,
          sectors: [],
        }}
      />,
    );
    const terms = screen.getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual(['Country', 'Category']);
  });

  it('shows the stage, the deadline and a live countdown while open', () => {
    renderWithIntl(<TenderLedgerRow tender={TENDER} />);
    expect(screen.getByText('Open')).toBeTruthy();
    expect(screen.getByText('30 October 2099')).toBeTruthy();
    const timer = screen.getByRole('timer');
    expect(within(timer).getByText('Time left', { exact: false })).toBeTruthy();
  });

  it('marks a tender the risk radar flagged, linking to its risk block, and leaves context out', () => {
    renderWithIntl(<TenderLedgerRow tender={{ ...TENDER, radarLevel: 'high' }} />);
    const mark = screen.getByRole('link', { name: 'Risk: High' });
    expect(mark.getAttribute('href')).toContain('OP00459233');
    expect(mark.getAttribute('href')?.endsWith('#radar')).toBe(true);
    renderWithIntl(<TenderLedgerRow tender={{ ...TENDER, id: 'OP2', radarLevel: 'info' }} />);
    expect(screen.queryAllByRole('link', { name: /^Risk:/ })).toHaveLength(1);
  });

  it('shows no countdown once the tender is closed', () => {
    renderWithIntl(<TenderLedgerRow tender={{ ...TENDER, stage: 'closed' }} />);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByText('Closed')).toBeTruthy();
  });

  it('says so when no deadline was published', () => {
    renderWithIntl(<TenderLedgerRow tender={{ ...TENDER, deadline: null }} />);
    expect(screen.getByText('No deadline published')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('shows the tender budget with its type, and at most two sectors', () => {
    renderWithIntl(
      <TenderLedgerRow
        tender={{
          ...TENDER,
          budget: { amount: 320_420, currency: 'USD', type: 'maximum' },
          sectors: ['transport', 'energy', 'health', 'ict'],
        }}
      />,
    );
    const facts = new Map(
      screen
        .getAllByRole('term')
        .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
    );
    expect(facts.get('Budget')).toBe('USD 320,420, ceiling');
    expect(facts.get('Sector')).toBe('Transport, Energy +2');
  });

  it('marks a forecast as one, with no countdown and no missing-deadline note', () => {
    renderWithIntl(<TenderLedgerRow tender={{ ...TENDER, kind: 'upcoming', deadline: null }} />);
    expect(screen.getByText('Forecast · Announced')).toBeTruthy();
    expect(screen.getByText('Not open for submissions yet')).toBeTruthy();
    expect(screen.queryByText('No deadline published')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull();
  });
});
