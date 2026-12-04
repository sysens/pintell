import { getMessages } from '@pintell/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { EMPTY_TENDER_QUERY, type TenderQuery } from '@/lib/tenders/filters';
import { routerPush } from '@/testing/navigation-mock';
import { renderWithIntl } from '@/testing/render';

import { AdvancedFilters, type AdvancedFilterLabels } from './advanced-filters';
import type { AdvancedOptions } from './advanced-fields';
import { TenderListNavigationProvider } from './list-navigation';

const { authorities } = vi.hoisted(() => ({
  authorities: vi.fn<() => Promise<{ items: { value: string; count: number; label: null }[] }>>(),
}));

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('@/lib/api/browser', () => ({ useApiClient: () => ({ tenders: { authorities } }) }));

const { webTenders } = getMessages('en');
const { advanced, projectFilters } = webTenders;

const LABELS: AdvancedFilterLabels = {
  toggle: advanced.toggle,
  hide: advanced.hide,
  apply: advanced.apply,
  reset: advanced.reset,
  more: advanced.more,
  deadlineFrom: advanced.deadlineFrom,
  deadlineTo: advanced.deadlineTo,
  projectId: advanced.projectId,
  projectIdHint: advanced.projectIdHint,
  hasDocuments: advanced.hasDocuments,
  hasDeadline: projectFilters.hasDeadline,
  errors: {
    range: advanced.invalidRange,
    project: advanced.invalidProject,
    amount: projectFilters.invalidAmount,
  },
  project: {
    ...projectFilters,
    statuses: { Active: 'Active', Pipeline: 'Pipeline', Closed: 'Closed', Dropped: 'Dropped' },
  },
  fields: {
    names: advanced.fields,
    picker: advanced.picker,
    match: advanced.match,
    groups: advanced.groups,
    eligibilities: advanced.eligibilities,
    radarLevels: advanced.radarLevels,
    budget: {
      min: advanced.budget.min,
      max: advanced.budget.max,
      top: 'USD 20,000,000+',
      hint: advanced.budget.hint,
    },
    authorities: advanced.authorities,
  },
};

const OPTIONS: AdvancedOptions = {
  regions: [{ value: 'region:cis_plus', label: 'CIS and Afghanistan', count: 900 }],
  countries: [{ value: 'Uzbekistan', label: 'Uzbekistan', count: 120 }],
  sectors: [{ value: 'energy', label: 'Energy', count: 40 }],
  categories: [{ value: 'supply', label: 'Goods', count: 30 }],
  sources: [{ value: 'adb', label: 'Asian Development Bank', count: 10 }],
  statuses: [
    {
      heading: 'Early intelligence',
      options: [{ value: 'pipeline', label: 'Project in preparation' }],
    },
    { heading: 'Procurement', options: [{ value: 'open', label: 'Open' }] },
  ],
  languages: [{ value: 'English', label: 'English', count: 100 }],
};

const ARCHIVE: TenderQuery = { ...EMPTY_TENDER_QUERY, focus: false };

beforeAll(() => {
  // jsdom has no layout: Radix and cmdk measure elements and scroll the active option into view.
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

function renderPanel(query: TenderQuery) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderWithIntl(
    <QueryClientProvider client={client}>
      <TenderListNavigationProvider query={query}>
        <AdvancedFilters labels={LABELS} options={OPTIONS} />
      </TenderListNavigationProvider>
    </QueryClientProvider>,
  );
}

function toggle(): HTMLElement {
  return screen.getByRole('button', { expanded: true });
}

function panel(button: HTMLElement): HTMLElement {
  const panelId = button.getAttribute('aria-controls') ?? '';
  const found = document.getElementById(panelId);
  if (found === null) {
    throw new Error(`No panel #${panelId}`);
  }
  return found;
}

// The panel renders every country, sector and method chip at once; on a shared CI runner a
// single render takes several seconds, so the 5 s default is a timing failure, not a bug.
describe('AdvancedFilters', { timeout: 30_000 }, () => {
  beforeEach(() => {
    routerPush.mockClear();
    authorities.mockReset();
  });

  it('starts closed, then slides open and shut with the toggle', () => {
    renderPanel(ARCHIVE);
    const button = screen.getByRole('button', { name: 'Advanced filters' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(panel(button).hasAttribute('inert')).toBe(true);
    expect(panel(button).dataset.state).toBe('closed');

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent).toContain('Hide advanced filters');
    expect(panel(button).hasAttribute('inert')).toBe(false);
    expect(panel(button).dataset.state).toBe('open');

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('starts open, with a count, when a filter only it sets is active', () => {
    renderPanel({ ...ARCHIVE, status: ['open'], budgetMin: 10_000 });
    expect(toggle().textContent).toContain('2');
    const [low, high] = screen.getAllByRole('slider');
    expect(low?.getAttribute('aria-valuetext')).toBe('USD 10,000');
    expect(high?.getAttribute('aria-valuetext')).toBe('USD 20,000,000+');
  });

  it('applies the staged choices together on "Search"', () => {
    renderPanel({ ...ARCHIVE, stage: ['closed'] });
    fireEvent.click(screen.getByRole('button', { name: 'Advanced filters' }));
    fireEvent.click(screen.getByRole('button', { name: /^Statuses/ }));
    fireEvent.click(screen.getByRole('option', { name: /Project in preparation/ }));
    fireEvent.click(screen.getByRole('option', { name: /Open/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Individual' }));
    expect(routerPush).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(routerPush).toHaveBeenCalledWith(
      '/tenders?eligibility=individual&focus=false&stage=closed&status=open&status=pipeline',
      { scroll: false },
    );
  });

  it('clears only its own filters on "Reset all"', () => {
    renderPanel({
      ...ARCHIVE,
      q: 'road',
      stage: ['closed'],
      status: ['open'],
      country: ['Uzbekistan'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset all' }));
    expect(routerPush).toHaveBeenCalledWith('/tenders?focus=false&q=road&stage=closed', {
      scroll: false,
    });
  });

  // There is no focus region any more (2026-12-04): the list the page opens in fixes nothing.
  it('offers every field in the list the page opens in', () => {
    renderPanel(EMPTY_TENDER_QUERY);
    expect(screen.getByRole('button', { name: /^Statuses/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Locations/ }));
    expect(screen.getByText('Regions')).toBeTruthy();
    expect(screen.getByRole('option', { name: /Uzbekistan/ })).toBeTruthy();
  });

  it('searches contracting authorities on the server and survives a failure', async () => {
    authorities.mockResolvedValueOnce({
      items: [{ value: 'Ministry of Energy', count: 12, label: null }],
    });
    renderPanel({ ...ARCHIVE, authority: ['Road Agency'] });
    fireEvent.click(screen.getByRole('button', { name: /^Contracting authorities/ }));
    // A shared CI runner can take longer than findBy's 1 s to answer; the debounce alone is 300 ms.
    const settled = { timeout: 5000 };
    expect(await screen.findByRole('option', { name: /Ministry of Energy/ }, settled)).toBeTruthy();
    expect(screen.getByRole('option', { name: /Road Agency/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(authorities).toHaveBeenCalledWith({ limit: 30 }, expect.anything());

    authorities.mockRejectedValueOnce(new Error('404'));
    fireEvent.change(screen.getByPlaceholderText(advanced.authorities.search), {
      target: { value: 'water' },
    });
    expect(await screen.findByText(advanced.authorities.failed, {}, settled)).toBeTruthy();
    expect(screen.getByRole('option', { name: /Road Agency/ })).toBeTruthy();
  });
});
