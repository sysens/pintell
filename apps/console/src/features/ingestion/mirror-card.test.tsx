import type { MirrorStatus } from '@pintell/contracts';
import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useFormat } from '@/lib/format/use-format';

import { MirrorCard } from './mirror-card';

const mocks = vi.hoisted(() => ({
  mirror: vi.fn<() => Promise<MirrorStatus>>(),
}));

vi.mock('@/lib/api/use-api', () => ({
  useApi: () => ({ console: { mirror: mocks.mirror } }),
}));

function Harness() {
  const format = useFormat();
  return <MirrorCard format={format} />;
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={getMessages('en')}>
        <Harness />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const SHADOW: MirrorStatus = {
  mode: 'shadow',
  cursorMode: 'shadow',
  appliedSeq: '1200',
  announcedSeq: '1250',
  caughtUpAt: '2026-10-25T09:58:30.000Z',
  lagSeconds: 90,
  seeding: null,
  lastRun: {
    at: '2026-10-25T09:58:31.000Z',
    status: 'caught_up',
    durationMs: 840,
    events: 12,
    applied: 0,
    compared: 12,
    discrepancies: 1,
    error: null,
  },
  discrepancies: {
    total: 1,
    byField: [{ entity: 'notice', field: 'title', count: 1 }],
    samples: [
      {
        entity: 'notice',
        entityId: 'OP00412345',
        field: 'title',
        local: 'Old title',
        feed: 'New title',
        seq: '1199',
        lastSeenAt: '2026-10-25T09:58:31.000Z',
      },
    ],
  },
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('MirrorCard', () => {
  it('shows the mode, the cursor, the last pull and the open differences', async () => {
    mocks.mirror.mockResolvedValue(SHADOW);
    renderCard();
    expect(await screen.findByText('Shadow: compared, not written')).toBeTruthy();
    expect(screen.getByText('1200')).toBeTruthy();
    expect(screen.getByText('Last announced: 1250')).toBeTruthy();
    expect(screen.getByText('Caught up')).toBeTruthy();
    expect(screen.getByText('notice OP00412345 · title: Old title → New title')).toBeTruthy();
  });

  it('stays out of the way while the mirror is off and has never run', async () => {
    mocks.mirror.mockResolvedValue({
      ...SHADOW,
      mode: 'off',
      cursorMode: null,
      appliedSeq: null,
      lastRun: null,
    });
    const { container } = renderCard();
    await vi.waitFor(() => {
      expect(mocks.mirror).toHaveBeenCalled();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container.textContent).toBe('');
  });
});
