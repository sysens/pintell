import type { AccountType, ConsoleVendorProfile } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useFormat } from '@/lib/format/use-format';

import { VendorProfileCard } from './vendor-profile-card';

const api = vi.hoisted(() => ({
  profile: vi.fn<(id: string) => Promise<ConsoleVendorProfile>>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { organizations: { profile: api.profile } } }),
}));

const NEVER_SAVED: ConsoleVendorProfile = {
  organizationId: 'org_acme',
  kind: null,
  country: null,
  sectors: [],
  countries: [],
  capability: { scalars: {}, collections: {} },
  consentedAt: null,
  createdAt: null,
  updatedAt: null,
  updatedBy: null,
};

function Harness({ accountType }: { accountType: AccountType }) {
  return (
    <VendorProfileCard organizationId="org_acme" accountType={accountType} format={useFormat()} />
  );
}

function renderCard(accountType: AccountType = 'company') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <QueryClientProvider client={queryClient}>
        <Harness accountType={accountType} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

// The first render loads Radix, TanStack and the message catalogue into a cold jsdom.
describe('VendorProfileCard', { timeout: 30_000 }, () => {
  beforeEach(() => {
    api.profile.mockReset();
  });

  it('reads a never-saved profile as nothing declared', async () => {
    api.profile.mockResolvedValue(NEVER_SAVED);
    renderCard();
    await screen.findByText(
      'The organization has not saved its profile yet, so nothing is declared.',
      undefined,
      { timeout: 15_000 },
    );
    expect(api.profile).toHaveBeenCalledWith('org_acme', expect.anything());
    // Nine editor values and four collections, every one marked as not declared.
    expect(screen.getAllByText('Not declared')).toHaveLength(2 + 9 + 4);
  });

  it('tells a collection declared empty from one not declared, and lists records', async () => {
    api.profile.mockResolvedValue({
      ...NEVER_SAVED,
      kind: 'firm',
      sectors: ['consulting'],
      capability: {
        scalars: {
          annual_turnover_avg: { amount: 2_500_000, currency: 'USD' },
          not_debarred: true,
        },
        collections: {
          contracts: [{ description: 'Road design', completed_year: 2021 }],
          experts: [],
        },
      },
      updatedAt: '2026-09-20T10:00:00.000Z',
      updatedBy: { id: 'user_admin', name: 'Aziz' },
    });
    renderCard();
    await screen.findByText('2 of 9 values and 2 of 4 record types declared', undefined, {
      timeout: 15_000,
    });
    expect(screen.getByText('2,500,000 USD')).toBeTruthy();
    expect(screen.getByText('Declared: none')).toBeTruthy();
    const contracts = screen.getByRole('region', { name: 'Completed contracts' });
    expect(within(contracts).getByText('1 record')).toBeTruthy();
    expect(within(contracts).getByText('Road design')).toBeTruthy();
    expect(within(contracts).getByText('2021')).toBeTruthy();
  });

  it('shows an expert account its expert profile instead of a company’s', async () => {
    api.profile.mockResolvedValue({
      ...NEVER_SAVED,
      kind: 'individual',
      capability: {
        scalars: { academic_degree_level: 2 },
        collections: { languages: [{ language: 'English', proficiency: 'fluent' }] },
      },
      updatedAt: '2026-09-28T10:00:00.000Z',
    });
    renderCard('expert');
    await screen.findByText('1 of 6 values and 1 of 4 record types declared', undefined, {
      timeout: 15_000,
    });
    expect(screen.getByText('Declared expert profile')).toBeTruthy();
    expect(screen.getByText(/Highest completed degree/)).toBeTruthy();
    const languages = screen.getByRole('region', { name: 'Languages' });
    expect(within(languages).getByText('English')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Completed contracts' })).toBeNull();
  });
});
