import type {
  DeleteExpertCategoryResponse,
  ExpertCategory,
  ExpertCategoryListResponse,
} from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { queryKeys } from '@/lib/api/query-keys';

import { DeleteCategoryButton } from './category-delete-button';

const mocks = vi.hoisted(() => ({
  remove: vi.fn<(id: string) => Promise<DeleteExpertCategoryResponse>>(),
  succeeded: vi.fn<(message: string) => void>(),
  failed: vi.fn<(error: Error) => void>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { expertCategories: { remove: mocks.remove } } }),
}));

vi.mock('@/components/feedback/use-feedback', () => ({
  useFeedback: () => ({ succeeded: mocks.succeeded, failed: mocks.failed, jobQueued: vi.fn() }),
}));

const ENERGY: ExpertCategory = {
  id: 'cat-energy',
  name: 'Energy',
  isActive: true,
  position: 10,
  expertCount: 3,
  createdAt: '2026-01-10T09:00:00.000Z',
  updatedAt: '2026-02-01T09:00:00.000Z',
};

function renderButton(category: ExpertCategory) {
  const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  queryClient.setQueryData<ExpertCategoryListResponse>(queryKeys.expertCategories, {
    items: [category],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={getMessages('en')}>
        <DeleteCategoryButton category={category} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

function confirmDelete(): HTMLElement {
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Delete “Energy”?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
  return dialog;
}

describe('DeleteCategoryButton', () => {
  beforeEach(() => {
    mocks.remove.mockReset();
    mocks.succeeded.mockReset();
  });

  it('warns that a category in use will be deactivated, then reports that it was', async () => {
    mocks.remove.mockResolvedValue({
      outcome: 'deactivated',
      category: { ...ENERGY, isActive: false },
    });
    const queryClient = renderButton(ENERGY);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(
      screen.getByText(
        '3 experts carry this category, so it will be deactivated instead of deleted and stay on their profiles.',
      ),
    ).toBeTruthy();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    );

    await waitFor(() => {
      expect(mocks.succeeded).toHaveBeenCalledWith(
        '“Energy” is carried by 3 experts, so it was deactivated instead of deleted.',
      );
    });
    expect(mocks.remove).toHaveBeenCalledWith('cat-energy');
    expect(
      queryClient.getQueryData<ExpertCategoryListResponse>(queryKeys.expertCategories)?.items,
    ).toEqual([{ ...ENERGY, isActive: false }]);
  });

  it('reports a deletion and drops the category from the list', async () => {
    mocks.remove.mockResolvedValue({ outcome: 'deleted' });
    const queryClient = renderButton({ ...ENERGY, expertCount: 0 });

    confirmDelete();

    await waitFor(() => {
      expect(mocks.succeeded).toHaveBeenCalledWith('“Energy” was deleted.');
    });
    expect(
      queryClient.getQueryData<ExpertCategoryListResponse>(queryKeys.expertCategories)?.items,
    ).toEqual([]);
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
  });
});
