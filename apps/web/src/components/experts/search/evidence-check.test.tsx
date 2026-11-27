import type { ExpertSearchPosition } from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl as renderIntl } from '@/testing/render';

import { SearchPosition } from './search-position';
import { POSITION } from './testing/position-fixtures';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

const checkEvidence = vi.fn<(searchId: string, positionId: string) => Promise<object>>();

/** The evidence check under a position asks the API through a query client. */
function renderWithIntl(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return renderIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('the evidence check of a position', () => {
  beforeEach(() => {
    checkEvidence.mockReset();
    apiStub.client = { organization: { expertSearches: { checkEvidence } } };
  });

  const [first, second] = POSITION.matches;
  if (first === undefined || second === undefined) {
    throw new Error('fixture');
  }
  const CHECKED: ExpertSearchPosition = {
    ...POSITION,
    matches: [
      {
        ...first,
        evidence: {
          score: 82,
          model: 'claude-sonnet-5-5',
          checkedAt: '2026-11-27T09:00:00.000Z',
          items: [
            {
              requirement: 'specific',
              outcome: 'partial',
              quote: 'Supervision of rigid pavement works',
              reason: 'Seven of the ten years asked are shown.',
            },
            { requirement: 'education', outcome: 'unknown', quote: null, reason: '' },
          ],
        },
      },
      second,
    ],
  };

  it('asks for the candidates no check has read, saying what it costs', async () => {
    checkEvidence.mockResolvedValue({ status: 'queued', candidates: 2, remainingToday: 98 });
    renderWithIntl(<SearchPosition searchId="es_1" position={POSITION} />);
    expect(screen.getByText(/uses your organization’s AI allowance/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Check 2 profiles with AI' }));
    await waitFor(() => {
      expect(checkEvidence).toHaveBeenCalledWith('es_1', 'p1');
    });
  });

  it('shows what the model found on a checked candidate, with the words it quoted', () => {
    renderWithIntl(<SearchPosition searchId="es_1" position={CHECKED} />);
    const [confirmed] = screen.getAllByRole('article').slice(1);
    if (confirmed === undefined) {
      throw new Error('expected a match');
    }
    expect(within(confirmed).getByText('AI 82%')).toBeTruthy();
    expect(within(confirmed).getByText('Experience in the specialty')).toBeTruthy();
    expect(within(confirmed).getByText('in part')).toBeTruthy();
    expect(within(confirmed).getByText('Supervision of rigid pavement works')).toBeTruthy();
    expect(within(confirmed).getByText('Seven of the ten years asked are shown.')).toBeTruthy();
    // One candidate is left unchecked: the button offers that one.
    expect(screen.getByRole('button', { name: 'Check 1 profile with AI' })).toBeTruthy();
  });

  it('says a check is under way, why the last one failed, and when nobody is left', () => {
    const running = renderWithIntl(
      <SearchPosition
        searchId="es_1"
        position={{ ...POSITION, evidenceCheck: { state: 'running', failureCode: null } }}
      />,
    );
    const button = screen.getByRole('button', { name: 'Reading the profiles…' });
    expect(button.hasAttribute('disabled')).toBe(true);
    running.unmount();
    const failed = renderWithIntl(
      <SearchPosition
        searchId="es_1"
        position={{
          ...POSITION,
          evidenceCheck: { state: 'failed', failureCode: 'quota_exhausted' },
        }}
      />,
    );
    expect(screen.getByText(/monthly AI allowance is used up/u)).toBeTruthy();
    failed.unmount();
    const everyone = CHECKED.matches.map((match) => ({ ...match, evidence: first.evidence }));
    renderWithIntl(
      <SearchPosition
        searchId="es_1"
        position={{
          ...CHECKED,
          matches: everyone.map((match) => ({
            ...match,
            evidence: CHECKED.matches[0]?.evidence ?? null,
          })),
        }}
      />,
    );
    expect(screen.getByText('Every candidate shown here was checked with AI.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /with AI/u })).toBeNull();
  });
});
