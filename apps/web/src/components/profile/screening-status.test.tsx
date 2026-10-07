import type { OrganizationScreening } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl } from '@/testing/render';

import { ScreeningStatus } from './screening-status';

const screening = vi.fn<() => Promise<OrganizationScreening>>();

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const SOURCES = [
  'IDB Sanctioned Firms and Individuals (Inter-American Development Bank)',
  'AIIB Debarment List (Asian Infrastructure Investment Bank)',
];

function renderStatus() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <ScreeningStatus />
    </QueryClientProvider>,
  );
}

describe('ScreeningStatus', { timeout: 60_000 }, () => {
  beforeEach(() => {
    screening.mockReset();
    apiStub.client = { organization: { screening } };
  });

  it('says when the firm has not been screened yet', async () => {
    screening.mockResolvedValue({ screening: null });
    renderStatus();
    expect(
      await screen.findByText(
        'Not screened yet. The screening runs weekly and after a profile save.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/remains your firm’s own responsibility/)).toBeTruthy();
  });

  it('reports a clear screening with when it ran and which lists it read', async () => {
    screening.mockResolvedValue({
      screening: {
        result: 'no_match',
        matches: [],
        sources: SOURCES,
        checkedAt: '2026-10-05T06:30:00.000Z',
      },
    });
    renderStatus();
    expect(await screen.findByText('No close name found')).toBeTruthy();
    expect(screen.getByText('Checked 5 October 2026, 06:30')).toBeTruthy();
    expect(screen.getByText(`Lists read: ${SOURCES.join('; ')}`)).toBeTruthy();
    expect(screen.queryByText(/Possible match/)).toBeNull();
  });

  it('shows a close name as a possible match to review, never as a finding', async () => {
    screening.mockResolvedValue({
      screening: {
        result: 'possible_match',
        matches: [
          {
            entryId: 'idb-4411',
            name: 'NAVOI ENGINEERING LLC',
            matchedName: 'Navoiy Muhandislik MChJ',
            score: 0.92,
            source: 'IDB',
            sanctionedBy: 'World Bank',
            nationality: 'Uzbekistan',
            until: null,
          },
          {
            entryId: 'aiib-17',
            name: 'NAVOIY MUHANDISLIK',
            matchedName: 'Navoiy Muhandislik',
            score: 0.88,
            source: 'AIIB',
            sanctionedBy: null,
            nationality: null,
            until: '2027-03-31',
          },
        ],
        sources: SOURCES,
        checkedAt: '2026-10-05T06:30:00.000Z',
      },
    });
    renderStatus();
    expect(await screen.findByText('Possible match — please review')).toBeTruthy();
    expect(screen.getByText(/A possible match is not a finding/)).toBeTruthy();
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const first = within(items[0] ?? document.body);
    expect(first.getByText('NAVOI ENGINEERING LLC')).toBeTruthy();
    expect(first.getByText('Navoiy Muhandislik MChJ')).toBeTruthy();
    expect(first.getByText('92%')).toBeTruthy();
    expect(first.getByText('World Bank')).toBeTruthy();
    expect(first.getByText('Ongoing')).toBeTruthy();
    const second = within(items[1] ?? document.body);
    expect(second.getByText('31 March 2027')).toBeTruthy();
    expect(second.getAllByText('Not stated')).toHaveLength(2);
    expect(screen.queryByText(/debarred/i)).toBeNull();
  });

  it('offers a retry when the screening cannot be read', async () => {
    screening.mockRejectedValue(new Error('The screening could not be loaded.'));
    renderStatus();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'The screening could not be loaded.',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
