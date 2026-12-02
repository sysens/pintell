import { ApiRequestError } from '@pintell/api-client';
import type {
  AssessedRequirement,
  Assessment,
  DecisionCard as Decision,
  SimilarityRequestResponse,
} from '@pintell/contracts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiStub } from '@/testing/api-stub';
import { renderWithIntl } from '@/testing/render';

import { DecisionCard } from './decision-card';
import { SIMILARITY_REFRESH_MS, SimilarityCheck, similarityUndecided } from './similarity-check';

const requestSimilarity = vi.fn<(tenderId: string) => Promise<SimilarityRequestResponse>>();
const onRefresh = vi.fn<() => void>();

vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));
vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const TENDER = 'AIIB-BWSP-WS-03';
const ACTION = 'Check similar work with AI';

function requirement(id: string, overrides: Partial<AssessedRequirement>): AssessedRequirement {
  return {
    id,
    key: 'similar_assignments',
    labels: { uz: id, en: id, ru: id },
    description: `${id}.`,
    expression: { kind: 'scalar', key: 'staff_total', op: '>=', value: 10 },
    importance: 'high',
    isMandatory: true,
    appliesTo: 'single',
    layer: 'L2',
    grounding: 'verified',
    evidenceQuote: `${id} as the notice states it.`,
    sourceDocumentId: null,
    section: 'notice',
    confidence: 0.9,
    reviewStatus: 'not_required',
    isPrivate: false,
    verdict: 'unknown',
    engineVerdict: 'unknown',
    decidedBy: 'engine',
    declaration: null,
    conflict: false,
    standing: 'counted',
    notApplicableReason: null,
    unknownReason: 'similarity_undecided',
    missing: [],
    trace: { label: id, verdict: 'unknown', detail: '', unknownReason: null, children: [] },
    ...overrides,
  };
}

const NONE = { satisfied: 0, failed: 0, unknown: 0, total: 0 };
const DECISION: Decision = {
  gates: [],
  gateCriteria: NONE,
  minimum: { satisfied: 1, failed: 0, unknown: 2, total: 3 },
  graded: NONE,
  recommendation: 'complete_profile',
  gaps: [],
  needsEvidence: [],
  needsClarification: [],
  tenderRules: null,
};

function renderWith(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  renderWithIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

function check(count: number): ReactElement {
  return <SimilarityCheck tenderId={TENDER} count={count} onRefresh={onRefresh} />;
}

describe('SimilarityCheck', { timeout: 60_000 }, () => {
  beforeEach(() => {
    requestSimilarity.mockReset();
    onRefresh.mockReset();
    apiStub.client = { compliance: { requestSimilarity } };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts only the counted criteria open on similarity', () => {
    const groups: Assessment['groups'] = [
      {
        group: 'experience',
        requirements: [
          requirement('req-water', {}),
          requirement('req-roads', {}),
          requirement('req-hidden', { standing: 'awaiting_review' }),
          requirement('req-missing', { unknownReason: 'missing_records' }),
        ],
      },
    ];
    expect(similarityUndecided(groups)).toBe(2);
    expect(similarityUndecided([])).toBe(0);
  });

  it('sits in the decision card and says a “not similar” answer never counts against the firm', () => {
    renderWith(
      <DecisionCard decision={DECISION} groups={[]} radarHref="#radar">
        {check(2)}
      </DecisionCard>,
    );
    const card = screen.getByRole('heading', { name: 'Bid decision' }).closest('section');
    const section = screen.getByRole('region', { name: 'Similar work' });
    expect(card?.contains(section)).toBe(true);
    expect(section.textContent).toContain('2 criteria are open only because');
    expect(section.textContent).toContain('never held against your firm');
    expect(within(section).getByRole('button', { name: ACTION })).toBeTruthy();
    expect(requestSimilarity).not.toHaveBeenCalled();
  });

  it('queues the check, then reloads the assessment after 20 seconds and after a minute', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    requestSimilarity.mockResolvedValue({ status: 'queued', criteria: 2, remainingToday: 28 });
    renderWith(check(2));
    fireEvent.click(screen.getByRole('button', { name: ACTION }));
    expect(await screen.findByText(/Checking 2 criteria…/)).toBeTruthy();
    expect(requestSimilarity).toHaveBeenCalledWith(TENDER);
    expect(screen.getByRole('button', { name: ACTION }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByText(/left for the AI check today/)).toBeNull();

    expect(onRefresh).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SIMILARITY_REFRESH_MS[0]);
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SIMILARITY_REFRESH_MS[1] - SIMILARITY_REFRESH_MS[0]);
    });
    expect(onRefresh).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: ACTION }).hasAttribute('disabled')).toBe(false);
  });

  it('says when the day’s allowance is used up', async () => {
    requestSimilarity.mockResolvedValue({
      status: 'limit_reached',
      criteria: 2,
      remainingToday: 0,
    });
    renderWith(check(2));
    fireEvent.click(screen.getByRole('button', { name: ACTION }));
    expect(
      await screen.findByText('Today’s AI similarity checks are used up. Try again tomorrow.'),
    ).toBeTruthy();
    expect(screen.getByText('No criteria left for the AI check today.')).toBeTruthy();
    expect(screen.getByRole('button', { name: ACTION }).hasAttribute('disabled')).toBe(false);
  });

  it('says when every candidate project was already judged', async () => {
    requestSimilarity.mockResolvedValue({
      status: 'nothing_to_judge',
      criteria: 0,
      remainingToday: 12,
    });
    renderWith(check(1));
    fireEvent.click(screen.getByRole('button', { name: ACTION }));
    expect(await screen.findByText(/Nothing new to check/)).toBeTruthy();
    expect(onRefresh).not.toHaveBeenCalled();
    expect(screen.getByText('12 criteria left for the AI check today.')).toBeTruthy();
  });

  it('shows a refused request as an error', async () => {
    requestSimilarity.mockRejectedValue(
      new ApiRequestError({ code: 'feature_disabled', status: 403, message: 'switched off' }),
    );
    renderWith(check(1));
    fireEvent.click(screen.getByRole('button', { name: ACTION }));
    expect((await screen.findByRole('alert')).textContent).toBe('switched off');
  });
});
