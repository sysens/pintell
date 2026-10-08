import { ApiRequestError, type PartnerInput } from '@pintell/api-client';
import type { Partner, PartnerList } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl } from '@/testing/render';
import { chooseOption } from '@/testing/select';

import { PartnersSection } from './partners-section';

const api = {
  list: vi.fn<() => Promise<PartnerList>>(),
  create: vi.fn<(body: PartnerInput) => Promise<Partner>>(),
  update: vi.fn<(id: string, body: PartnerInput) => Promise<Partner>>(),
  remove: vi.fn<(id: string) => Promise<void>>(),
};

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const ID = '0b9e5f0a-3c11-4d43-9d1f-6f3b3a9a0c02';
const NAME = 'Fiktiv Water Consult GmbH';

const PARTNER: Partner = {
  id: ID,
  name: NAME,
  country: 'Germany',
  relationship: 'past_jv',
  capability: {
    scalars: {},
    collections: {
      contracts: [{ title: 'Tashkent water supply', completed_year: 2023 }],
      turnover: [
        { year: 2024, total: { amount: 40_000_000, currency: 'USD' } },
        { year: 2023, total: { amount: 38_000_000, currency: 'USD' } },
      ],
    },
  },
  updatedAt: '2026-10-01T09:00:00.000Z',
};

function partnerNumber(index: number): Partner {
  return {
    ...PARTNER,
    id: `${ID.slice(0, -2)}${String(index).padStart(2, '0')}`,
    name: `Firm ${String(index)}`,
  };
}

function renderSection(canEdit = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <PartnersSection
        canEdit={canEdit}
        countries={[{ value: 'Germany', label: 'Germany' }]}
        currentYear={2026}
      />
    </QueryClientProvider>,
  );
}

// The partner form lays out every company section into a cold jsdom.
describe('PartnersSection', { timeout: 120_000 }, () => {
  beforeEach(() => {
    for (const call of Object.values(api)) {
      call.mockReset();
    }
    api.list.mockResolvedValue({ items: [PARTNER] });
    apiStub.client = { organization: { partners: api } };
    // jsdom has no layout: the choice lists and dialogs measure what they show.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('lists each partner with how it is known and how much of it is declared', async () => {
    renderSection();
    // The first render of the file pays for the cold catalogue and jsdom.
    expect(await screen.findByRole('heading', { name: NAME }, { timeout: 15_000 })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'H. JV partners' })).toBeTruthy();
    expect(screen.getByText('Past JV partner')).toBeTruthy();
    expect(screen.getByText('Germany')).toBeTruthy();
    expect(screen.getByText('1 project · 2 turnover years')).toBeTruthy();
    expect(screen.getByText('1 of 10 partners')).toBeTruthy();
  });

  it('adds a partner in the company profile’s own terms', async () => {
    api.create.mockResolvedValue({ ...PARTNER, id: partnerNumber(3).id, name: 'Navoiy Roads' });
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a partner' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a JV partner' });
    expect(within(dialog).getByText('C. Financial details')).toBeTruthy();
    expect(within(dialog).getByRole('region', { name: 'Projects' })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Partner’s name'), {
      target: { value: 'Navoiy Roads' },
    });
    chooseOption(within(dialog).getByLabelText('How you know the partner'), 'Subconsultant');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save the partner' }));
    await waitFor(() => {
      expect(api.create).toHaveBeenCalledWith({
        name: 'Navoiy Roads',
        country: null,
        relationship: 'subconsultant',
        capability: { scalars: {}, collections: {} },
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(api.list).toHaveBeenCalledTimes(2);
  });

  it('marks the fields a refused save names, with a list that links to them', async () => {
    api.update.mockRejectedValue(
      new ApiRequestError({
        code: 'invalid',
        status: 422,
        message: 'Some partner fields need correcting.',
        fields: [{ path: 'capability.collections.contracts.0.sector', code: 'unknown_code' }],
      }),
    );
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: `Edit ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: `Edit ${NAME}` });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save the partner' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert.textContent).toContain('The partner was not saved.');
    const link = within(alert).getByRole('link', { name: 'Projects, record 1: Sector' });
    expect(link.getAttribute('href')).toBe('#partner-collection-contracts');
    expect(api.update.mock.calls[0]?.[0]).toBe(ID);
    expect(dialog.querySelector('#partner-collection-contracts')).toBeTruthy();
  });

  it('deletes a partner only after asking', async () => {
    api.remove.mockResolvedValue(undefined);
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: `Delete ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: `Delete ${NAME}?` });
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete the partner' }));
    await waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith(ID);
    });
  });

  it('offers no new partner once ten are kept', async () => {
    api.list.mockResolvedValue({
      items: Array.from({ length: 10 }, (_, index) => partnerNumber(index)),
    });
    renderSection();
    expect(await screen.findByText('10 of 10 partners')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a partner' })).toBeNull();
    expect(screen.getByText(/You can keep up to 10 partners/)).toBeTruthy();
  });

  it('lets a member read a partner but change nothing', async () => {
    renderSection(false);
    expect(await screen.findByText(/Only an administrator/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a partner' })).toBeNull();
    expect(screen.queryByRole('button', { name: `Delete ${NAME}` })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: `Open ${NAME}` }));
    const dialog = await screen.findByRole('dialog', { name: NAME });
    expect(within(dialog).getByLabelText('Partner’s name').closest('fieldset')?.disabled).toBe(
      true,
    );
    expect(within(dialog).queryByRole('button', { name: 'Save the partner' })).toBeNull();
  });
});
