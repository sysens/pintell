import type { NameSanction, NameScreening } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl } from '@/testing/render';

import { PartnerScreening } from './partner-screening';

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const COSMOS: NameSanction = {
  listed: 'COSMOS YATIRIM HOLDING A.S.',
  sanctionedBy: 'World Bank',
  country: 'Turkiye',
  practice: 'Fraud',
  from: '2025-12-10',
  until: '2026-12-09',
  activeToday: true,
  barsBankTenders: true,
  match: 'similar',
  sameCountry: null,
  source: 'worldbank',
  url: 'https://www.worldbank.org/en/projects-operations/procurement/debarred-firms',
};

const SAVED: NameScreening = {
  state: 'ready',
  checkedAt: '2026-12-01T06:00:00.000Z',
  names: [{ name: 'Fiktiv Water Consult GmbH', screened: true, matches: [] }],
};

const api = {
  screening: vi.fn<() => Promise<NameScreening>>(),
  screen: vi.fn<(names: readonly string[]) => Promise<NameScreening>>(),
};

function renderScreening() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <PartnerScreening />
    </QueryClientProvider>,
  );
}

describe('PartnerScreening', () => {
  beforeEach(() => {
    api.screening.mockReset().mockResolvedValue(SAVED);
    api.screen.mockReset().mockResolvedValue({
      state: 'ready',
      checkedAt: '2026-12-01T06:00:00.000Z',
      names: [
        { name: 'Cosmos Yatırım Holding', screened: true, matches: [COSMOS] },
        { name: 'AO', screened: false, matches: [] },
      ],
    });
    apiStub.client = { organization: { partners: api } };
  });

  it('shows the saved partners as clear, with the lists’ date', async () => {
    renderScreening();
    expect(await screen.findByText('Fiktiv Water Consult GmbH')).toBeTruthy();
    expect(screen.getByText('Not on the lists')).toBeTruthy();
    expect(screen.getByText(/Debarment lists of/)).toBeTruthy();
  });

  it('screens typed names, reading a similar name as a question with its list linked', async () => {
    renderScreening();
    fireEvent.change(screen.getByLabelText(/Firm names, one per line/), {
      target: { value: 'Cosmos Yatırım Holding\n\n  AO  \n' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check the names' }));
    const row = (await screen.findByText('COSMOS YATIRIM HOLDING A.S.')).closest('li');
    expect(api.screen).toHaveBeenCalledWith(['Cosmos Yatırım Holding', 'AO']);
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('Similar name: needs a human check')).toBeTruthy();
    expect(cells.getByText('World Bank')).toBeTruthy();
    expect(cells.getByRole('link', { name: /Open the list/ }).getAttribute('href')).toBe(
      COSMOS.url,
    );
    expect(screen.getByText('Too short to check')).toBeTruthy();
  });

  it('refuses markup before calling the API', () => {
    renderScreening();
    fireEvent.change(screen.getByLabelText(/Firm names, one per line/), {
      target: { value: '<script>alert(1)</script>' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Check the names' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Enter 1 to 20 names/);
    expect(api.screen).not.toHaveBeenCalled();
  });

  it('says a stale list checked nobody', async () => {
    api.screening.mockResolvedValue({
      state: 'not_checked',
      reason: 'stale_sanctions_list',
      checkedAt: '2026-11-01T06:00:00.000Z',
    });
    renderScreening();
    expect(
      await screen.findByText(/Not checked: The debarment list is out of date\./),
    ).toBeTruthy();
  });
});
