import { ApiRequestError } from '@pintell/api-client';
import type { ConsoleRequirement, ConsoleRequirementListResponse } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ConsoleAccess } from '@/lib/access/access';
import { ConsoleAccessProvider } from '@/lib/access/context';

import { ReviewQueueView } from './review-queue-view';

interface ReviewBody {
  decision: 'approved' | 'rejected';
  note?: string;
}

const api = vi.hoisted(() => ({
  list: vi.fn<(query: object) => Promise<ConsoleRequirementListResponse>>(),
  review: vi.fn<(id: string, body: ReviewBody) => Promise<ConsoleRequirement>>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { requirements: { list: api.list, review: api.review } } }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/review/queue',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const ACCESS: ConsoleAccess = {
  userId: 'user_1',
  email: null,
  fullName: null,
  modules: ['review'],
  isSuperAdmin: false,
};

function requirement(id: string, confidence: number): ConsoleRequirement {
  return {
    id: `req-${id}`,
    noticeId: `OP000${id}`,
    noticeTitle: `Notice ${id}`,
    noticeCountry: null,
    noticeDeadlineDate: null,
    layer: 'L2',
    key: `other:key_${id}`,
    group: 'other',
    labels: { en: `Label ${id}`, uz: `Label ${id}`, ru: `Label ${id}` },
    description: `Requirement ${id}`,
    expression: { kind: 'exists', entity: 'contract' },
    appliesTo: 'single',
    isMandatory: true,
    importance: 'high',
    grounding: 'verified',
    reviewStatus: 'pending',
    confidence,
    evidenceQuote: `Quote ${id}`,
    sourceDocumentId: null,
    ownerOrganizationId: null,
    runId: null,
    createdAt: '2026-09-01T10:00:00Z',
    reviewedAt: null,
    reviewedBy: null,
    reviewNote: null,
  };
}

const B = requirement('b', 0.2);
// API order; the queue shows the lowest confidence first: b (20%), c (40%), a (60%).
const ROWS = [requirement('a', 0.6), B, requirement('c', 0.4)];
const LABELS = ['Label a', 'Label b', 'Label c'];

function page(items: ConsoleRequirement[]): ConsoleRequirementListResponse {
  return { items, page: 1, pageSize: 50, total: items.length, totalIsEstimate: false };
}

function renderQueue() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <QueryClientProvider client={queryClient}>
        <ConsoleAccessProvider access={ACCESS}>
          <ReviewQueueView />
        </ConsoleAccessProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

/** The key label of the row marked as selected. */
function selectedLabel(): string | undefined {
  const row = screen
    .getAllByRole('row')
    .find((element) => element.getAttribute('aria-current') === 'true');
  return LABELS.find((label) => row?.textContent.includes(label) === true);
}

/** Lets the mutation's asynchronous start (it cancels the list query first) run. */
async function settle() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

function press(key: string, target: Element = document.body) {
  fireEvent.keyDown(target, { key });
}

async function renderLoaded() {
  renderQueue();
  await screen.findByText('Quote b', { selector: 'p' }, { timeout: 15_000 });
}

// The first render loads Radix, TanStack and the message catalogue into a cold jsdom,
// which takes longer than the default 5 s on a loaded machine.
describe('ReviewQueueView', { timeout: 30_000 }, () => {
  beforeEach(() => {
    api.list.mockReset();
    api.review.mockReset();
    // Refetches after a decision stay in flight, so the tests see the optimistic cache.
    api.list
      .mockResolvedValueOnce(page(ROWS))
      .mockReturnValue(Promise.withResolvers<ConsoleRequirementListResponse>().promise);
    Element.prototype.scrollIntoView = vi.fn<Element['scrollIntoView']>();
  });

  it('lists the lowest confidence first and moves the selection with j/k and the arrows', async () => {
    await renderLoaded();
    expect(selectedLabel()).toBe('Label b');

    press('j');
    expect(selectedLabel()).toBe('Label c');
    press('ArrowDown');
    expect(selectedLabel()).toBe('Label a');
    press('j');
    expect(selectedLabel()).toBe('Label a');
    press('k');
    expect(selectedLabel()).toBe('Label c');
    press('ArrowUp');
    expect(selectedLabel()).toBe('Label b');
    expect(screen.getByText('Row 1 of 3: Label b, notice OP000b, confidence 20%.')).toBeTruthy();
  });

  it('approves the selected row with a, removes it at once and selects the next', async () => {
    const pending = Promise.withResolvers<ConsoleRequirement>();
    api.review.mockReturnValue(pending.promise);
    await renderLoaded();

    press('a');

    await waitFor(() => {
      expect(api.review).toHaveBeenCalledWith('req-b', { decision: 'approved' });
    });
    expect(api.review).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Quote b', { selector: 'p' })).toBeNull();
    expect(selectedLabel()).toBe('Label c');
    expect(screen.getByText('2 requirements awaiting review')).toBeTruthy();

    await act(async () => {
      pending.resolve({ ...B, reviewStatus: 'approved' });
      await pending.promise;
    });
    expect(screen.queryByText('Quote b', { selector: 'p' })).toBeNull();
  });

  it('ignores shortcuts while typing in the note, then rejects with the note on r', async () => {
    api.review.mockReturnValue(Promise.withResolvers<ConsoleRequirement>().promise);
    await renderLoaded();
    const note = screen.getByLabelText('Note for this decision (optional)');

    note.focus();
    fireEvent.change(note, { target: { value: '  Quote belongs to lot 2  ' } });
    press('j', note);
    press('a', note);
    press('r', note);
    await settle();
    expect(api.review).not.toHaveBeenCalled();
    expect(selectedLabel()).toBe('Label b');

    press('Escape', note);
    expect(document.activeElement).not.toBe(note);
    press('r');

    await waitFor(() => {
      expect(api.review).toHaveBeenCalledWith('req-b', {
        decision: 'rejected',
        note: 'Quote belongs to lot 2',
      });
    });
  });

  it('puts the row back when the decision fails', async () => {
    const pending = Promise.withResolvers<ConsoleRequirement>();
    api.review.mockReturnValue(pending.promise);
    await renderLoaded();

    press('r');
    await waitFor(() => {
      expect(screen.queryByText('Quote b', { selector: 'p' })).toBeNull();
    });

    await act(async () => {
      pending.reject(new ApiRequestError({ code: 'conflict', status: 409, message: 'Conflict' }));
      await pending.promise.catch(() => undefined);
    });

    await screen.findByText('Quote b', { selector: 'p' });
    expect(screen.getByText('3 requirements awaiting review')).toBeTruthy();
  });

  it('pauses shortcuts while a dialog is open and toggles the help with ?', async () => {
    await renderLoaded();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    press('j');
    expect(selectedLabel()).toBe('Label b');
    dialog.remove();

    press('?');
    expect(screen.getByRole('region', { name: 'Keyboard shortcuts' })).toBeTruthy();
    press('?');
    expect(screen.queryByRole('region', { name: 'Keyboard shortcuts' })).toBeNull();
  });
});
