import type { BulkOrganizationReviewInput } from '@pintell/api-client';
import type { BulkOrganizationReviewResponse, ConsoleOrganization } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { toast } from '@pintell/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BulkReviewBar } from './bulk-review-bar';
import { countOutcomes } from './use-organization-mutations';

const mocks = vi.hoisted(() => ({
  reviewMany:
    vi.fn<(body: BulkOrganizationReviewInput) => Promise<BulkOrganizationReviewResponse>>(),
  failed: vi.fn<(error: Error) => void>(),
  success: vi.fn<(message: string) => void>(),
  warning: vi.fn<(message: string, options: { description: string }) => void>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { organizations: { reviewMany: mocks.reviewMany } } }),
}));

vi.mock('@/components/feedback/use-feedback', () => ({
  useFeedback: () => ({ succeeded: vi.fn(), failed: mocks.failed, jobQueued: vi.fn() }),
}));

function organization(id: string, name: string): ConsoleOrganization {
  return {
    id,
    name,
    slug: null,
    status: 'pending',
    plan: 'trial',
    kind: null,
    country: null,
    memberCount: 1,
    tokenLimitOverride: null,
    effectiveLimit: 1000,
    usedTokens: 0,
    requests: 0,
    createdAt: '2026-09-01T08:00:00.000Z',
    reviewedAt: null,
    reviewedBy: null,
    lastActiveAt: null,
  };
}

const SELECTED = [organization('org_a', 'Acme'), organization('org_b', 'Beta')];

function renderBar(onClear = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={getMessages('en')}>
        <BulkReviewBar selected={SELECTED} onClear={onClear} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return onClear;
}

describe('BulkReviewBar', () => {
  const success = vi.spyOn(toast, 'success');
  const warning = vi.spyOn(toast, 'warning');

  beforeEach(() => {
    mocks.reviewMany.mockReset();
    success.mockReset();
    warning.mockReset();
  });

  it('confirms every selected organization after asking, then clears the selection', async () => {
    mocks.reviewMany.mockResolvedValue({
      results: [
        { id: 'org_a', outcome: 'updated' },
        { id: 'org_b', outcome: 'unchanged' },
      ],
    });
    const onClear = renderBar();
    expect(screen.getByText('2 organizations selected')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm selected' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Confirm 2 organizations?' });
    expect(within(dialog).getByText('Acme, Beta')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm selected' }));

    await waitFor(() => {
      expect(onClear).toHaveBeenCalled();
    });
    expect(mocks.reviewMany).toHaveBeenCalledWith({ ids: ['org_a', 'org_b'], status: 'confirmed' });
    expect(success).toHaveBeenCalledWith(
      '1 organization changed; 1 already in that state or no longer there.',
    );
  });

  it('rejects with one required note and warns when a decision is not in effect yet', async () => {
    mocks.reviewMany.mockResolvedValue({
      results: [
        { id: 'org_a', outcome: 'updated' },
        { id: 'org_b', outcome: 'failed' },
      ],
    });
    renderBar();
    fireEvent.click(screen.getByRole('button', { name: 'Reject selected' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Reject 2 organizations?' });
    const reject = within(dialog).getByRole('button', { name: 'Reject' });
    expect(reject).toHaveProperty('disabled', true);
    fireEvent.change(within(dialog).getByLabelText('Note for the vendor'), {
      target: { value: '  Not a registered firm  ' },
    });
    fireEvent.click(reject);

    await waitFor(() => {
      expect(warning).toHaveBeenCalled();
    });
    expect(mocks.reviewMany).toHaveBeenCalledWith({
      ids: ['org_a', 'org_b'],
      status: 'rejected',
      note: 'Not a registered firm',
    });
  });
});

describe('countOutcomes', () => {
  it('counts each outcome', () => {
    expect(
      countOutcomes({
        results: [
          { id: 'a', outcome: 'updated' },
          { id: 'b', outcome: 'updated' },
          { id: 'c', outcome: 'not_found' },
        ],
      }),
    ).toEqual({ updated: 2, unchanged: 0, not_found: 1, failed: 0 });
  });
});
