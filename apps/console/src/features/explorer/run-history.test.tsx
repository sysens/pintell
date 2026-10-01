import type { ConsoleExtractionRun, ExplorerNoticeRuns } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ConsoleAccess } from '@/lib/access/access';
import { ConsoleAccessProvider } from '@/lib/access/context';

import { RunHistoryCard } from './run-history';

const api = vi.hoisted(() => ({
  noticeRuns: vi.fn<(id: string) => Promise<ExplorerNoticeRuns>>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { explorer: { noticeRuns: api.noticeRuns } } }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

function run(overrides: Partial<ConsoleExtractionRun> = {}): ConsoleExtractionRun {
  return {
    id: 'a0000000-0000-4000-8000-000000000001',
    layers: ['L1', 'L2', 'L3'],
    status: 'ok',
    model: 'claude-opus-5',
    promptVersion: 'v5',
    inputTokens: 42_000,
    outputTokens: 1_800,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costUsd: 0.1234,
    durationMs: 480,
    error: null,
    documentId: null,
    ownerOrganizationId: null,
    requirements: 6,
    expertPositions: 1,
    startedAt: '2026-09-20T10:00:00.000Z',
    finishedAt: '2026-09-20T10:00:48.000Z',
    ...overrides,
  };
}

function renderCard(modules: ConsoleAccess['modules']) {
  const access: ConsoleAccess = {
    userId: 'user_1',
    email: null,
    fullName: null,
    modules,
    isSuperAdmin: false,
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <QueryClientProvider client={queryClient}>
        <ConsoleAccessProvider access={access}>
          <RunHistoryCard noticeId="OP00312345" projectId="P176543" />
        </ConsoleAccessProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

// The first render loads Radix, TanStack and the message catalogue into a cold jsdom.
describe('RunHistoryCard', { timeout: 30_000 }, () => {
  beforeEach(() => {
    api.noticeRuns.mockReset();
  });

  it('shows what each run read, produced and cost, and says when older runs were cut', async () => {
    api.noticeRuns.mockResolvedValue({
      items: [
        run(),
        run({
          id: 'a0000000-0000-4000-8000-000000000002',
          layers: ['L1'],
          model: null,
          promptVersion: null,
          status: 'failed',
          error: 'upstream 529',
          documentId: 'd0000000-0000-4000-8000-000000000001',
          ownerOrganizationId: 'org_acme',
          finishedAt: null,
        }),
      ],
      truncated: true,
    });
    renderCard(['explorer', 'compliance']);
    await screen.findByText('Rules only', undefined, { timeout: 15_000 });
    expect(api.noticeRuns).toHaveBeenCalledWith('OP00312345', expect.anything());
    expect(screen.getByText(/Only the newest 2 runs are listed\./)).toBeTruthy();
    expect(screen.getByText('Prompt v5')).toBeTruthy();
    expect(screen.getAllByText('6 requirements')).toHaveLength(2);
    expect(screen.getByText('upstream 529')).toBeTruthy();
    expect(screen.getByText('Not finished')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Document' }).getAttribute('href')).toBe(
      '/explorer/documents/d0000000-0000-4000-8000-000000000001?notice=OP00312345&project=P176543',
    );
    // Without the organizations module the upload's owner is named but not linked.
    expect(screen.getByText('Private upload').closest('a')).toBeNull();
  });

  it('links a private upload to its organization for an operator who may open it', async () => {
    api.noticeRuns.mockResolvedValue({
      items: [run({ ownerOrganizationId: 'org_acme' })],
      truncated: false,
    });
    renderCard(['explorer', 'compliance', 'organizations']);
    const link = await screen.findByRole('link', { name: 'Private upload' }, { timeout: 15_000 });
    expect(link.getAttribute('href')).toBe('/organizations/org_acme');
    expect(screen.queryByText(/Only the newest/)).toBeNull();
  });

  it('says so when no run has happened', async () => {
    api.noticeRuns.mockResolvedValue({ items: [], truncated: false });
    renderCard(['explorer', 'compliance']);
    await screen.findByText('No extraction has run on this notice yet.', undefined, {
      timeout: 15_000,
    });
  });
});
