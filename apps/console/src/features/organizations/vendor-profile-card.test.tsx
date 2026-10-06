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
    // The kind and country, 26 editor values and 7 collections, each marked as not declared.
    expect(screen.getAllByText('Not declared')).toHaveLength(2 + 26 + 7);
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
          ownership_type: 'state_100',
          core_business: ['design_institute', 'supervision'],
        },
        collections: {
          contracts: [
            {
              title: 'Road design',
              completed_year: 2021,
              firm_role: 'jv_lead',
              evidence_ids: ['d1'],
            },
          ],
          equipment: [],
        },
        evidence: { ownership_type: ['d2', 'd3'] },
      },
      updatedAt: '2026-09-20T10:00:00.000Z',
      updatedBy: { id: 'user_admin', name: 'Aziz' },
    });
    renderCard();
    await screen.findByText('3 of 26 values and 2 of 7 record types declared', undefined, {
      timeout: 15_000,
    });
    // An older value the editor no longer offers is still shown.
    expect(screen.getByText('2,500,000 USD')).toBeTruthy();
    expect(screen.getByText('Declared: none')).toBeTruthy();
    // Codes read as their labels, with the documents behind the fact.
    const legal = screen.getByRole('region', { name: 'Legal details' });
    expect(within(legal).getByText('100% state-owned')).toBeTruthy();
    expect(within(legal).getByText(/2 evidence documents/)).toBeTruthy();
    expect(within(legal).getByText('Design institute, Construction supervision')).toBeTruthy();
    const contracts = screen.getByRole('region', { name: 'Projects' });
    expect(within(contracts).getByText('1 record')).toBeTruthy();
    expect(within(contracts).getByText('Road design')).toBeTruthy();
    expect(within(contracts).getByText('2021')).toBeTruthy();
    expect(within(contracts).getByText('Joint-venture lead')).toBeTruthy();
    expect(within(contracts).getByText('1 evidence document')).toBeTruthy();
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
    expect(screen.queryByRole('region', { name: 'Projects' })).toBeNull();
  });
});
