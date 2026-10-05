import { ApiRequestError } from '@pintell/api-client';
import type { AnalysisRequestResponse, TenderAnalysis } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithIntl } from '@/testing/render';

import { AnalysisCard } from './analysis-card';

const { analysis, requestAnalysis } = vi.hoisted(() => ({
  analysis: vi.fn<() => Promise<TenderAnalysis>>(),
  requestAnalysis: vi.fn<() => Promise<AnalysisRequestResponse>>(),
}));

vi.mock('@/lib/api/browser', () => ({
  useApiClient: () => ({ compliance: { analysis, requestAnalysis } }),
  useApiErrorMessage: () => (error: Error) => error.message,
}));

const messages = getMessages('en').webCompliance.analysis;
const TENDER = 'ADB-CSRN-126011';

function view(state: TenderAnalysis['state'], overrides: Partial<TenderAnalysis> = {}) {
  return {
    noticeId: TENDER,
    state,
    lastRunAt: null,
    requested: false,
    available: true,
    quota: { used: 3, limit: 20 },
    ...overrides,
  };
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <AnalysisCard tenderId={TENDER} />
    </QueryClientProvider>,
  );
}

describe('AnalysisCard', () => {
  beforeEach(() => {
    analysis.mockReset();
    requestAnalysis.mockReset();
  });

  it('offers the check with today’s allowance, and shows the read once asked', async () => {
    analysis.mockResolvedValue(view('none'));
    requestAnalysis.mockResolvedValue({ ...view('queued', { requested: true }), charged: true });
    renderCard();
    expect(await screen.findByText('17 of 20 new checks left today')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: messages.action }));
    expect(await screen.findByText(messages.runningTitle)).toBeTruthy();
    expect(requestAnalysis).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows nothing for a tender already analysed', async () => {
    analysis.mockResolvedValue(view('done'));
    const { container } = renderCard();
    await vi.waitFor(() => {
      expect(analysis).toHaveBeenCalled();
    });
    expect(container.textContent).toBe('');
  });

  it('explains a used-up day after a failed check is retried', async () => {
    analysis.mockResolvedValue(view('failed'));
    requestAnalysis.mockRejectedValue(
      new ApiRequestError({ code: 'quota_exhausted', status: 429, message: 'used up' }),
    );
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: messages.retry }));
    expect(
      await screen.findByText(
        'Today’s 20 new checks are used up. Tenders already checked stay open; new ones can be checked tomorrow.',
      ),
    ).toBeTruthy();
  });

  it('offers no button on a tender that cannot be checked', async () => {
    analysis.mockResolvedValue(view('none', { available: false }));
    renderCard();
    expect(await screen.findByText(messages.closed)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
