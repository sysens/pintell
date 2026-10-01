import type { PruneActionInput } from '@pintell/api-client';
import type { ConsoleJob, JobAccepted } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFormat } from '@/lib/format/use-format';

import { PruneCard } from './prune-card';

const mocks = vi.hoisted(() => ({
  prune: vi.fn<(input: PruneActionInput) => Promise<JobAccepted>>(),
  job: vi.fn<(queue: string, id: string) => Promise<ConsoleJob>>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { actions: { prune: mocks.prune }, job: mocks.job } }),
}));

vi.mock('@/components/feedback/use-feedback', () => ({
  useFeedback: () => ({ failed: vi.fn(), jobQueued: vi.fn(), succeeded: vi.fn() }),
}));

/** The card with the real locale formatters, as its page builds it. */
function Harness() {
  const format = useFormat();
  return <PruneCard format={format} />;
}

const DRY_RUN: ConsoleJob = {
  id: 'job-1',
  queue: 'maintenance',
  name: 'prune-out-of-scope',
  state: 'completed',
  attemptsMade: 1,
  result: {
    dryRun: true,
    group: 'cis_plus',
    scanned: 10,
    outOfScope: 2,
    countries: ['India'],
    keepBlobs: false,
  },
  failedReason: null,
  createdAt: '2026-09-24T10:00:00.000Z',
  finishedAt: '2026-09-24T10:00:05.000Z',
};

function renderCard() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={getMessages('en')}>
        <Harness />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function confirm(buttonName: string, dialogName: string) {
  fireEvent.click(screen.getByRole('button', { name: buttonName }));
  const dialog = screen.getByRole('alertdialog', { name: dialogName });
  fireEvent.click(within(dialog).getByRole('button', { name: buttonName }));
}

describe('PruneCard', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('applies only the finished dry run it listed', async () => {
    mocks.prune.mockResolvedValue({ jobId: 'job-1', queue: 'maintenance' });
    mocks.job.mockResolvedValue(DRY_RUN);
    renderCard();
    const apply = screen.getByRole('button', { name: 'Delete' });
    expect(apply.hasAttribute('disabled')).toBe(true);

    confirm('List what would go', 'Run a prune dry run?');
    await waitFor(() => {
      expect(mocks.prune).toHaveBeenCalledWith({ apply: false });
    });
    expect(await screen.findByText('India')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Delete' }).hasAttribute('disabled')).toBe(false);
    });

    mocks.prune.mockResolvedValue({ jobId: 'job-2', queue: 'maintenance' });
    confirm('Delete', 'Delete the out-of-scope notices?');
    await waitFor(() => {
      expect(mocks.prune).toHaveBeenLastCalledWith({
        apply: true,
        keepBlobs: false,
        dryRunJobId: 'job-1',
      });
    });
  });

  it('keeps the apply locked when the dry run was refused', async () => {
    mocks.prune.mockResolvedValue({ jobId: 'job-1', queue: 'maintenance' });
    mocks.job.mockResolvedValue({
      ...DRY_RUN,
      result: { refused: true, reason: 'focus_ingestion_off' },
    });
    renderCard();
    confirm('List what would go', 'Run a prune dry run?');
    expect(await screen.findByText(/ingestion is not limited to the focus group/u)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete' }).hasAttribute('disabled')).toBe(true);
  });
});
