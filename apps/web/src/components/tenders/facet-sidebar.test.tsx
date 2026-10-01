import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EMPTY_TENDER_QUERY, type TenderQuery } from '@/lib/tenders/filters';
import { routerPush } from '@/testing/navigation-mock';
import { renderWithIntl } from '@/testing/render';

import { FacetSidebar, type FacetGroupView } from './facet-sidebar';
import { TenderListNavigationProvider } from './list-navigation';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

const GROUPS: FacetGroupView[] = [
  {
    key: 'source',
    title: 'Bank',
    selected: [],
    options: [
      { value: 'worldbank', label: 'World Bank', count: 1204 },
      { value: 'adb', label: 'ADB', count: 310 },
    ],
  },
  {
    key: 'countryGroup',
    title: 'Region',
    selected: ['cis_afghanistan'],
    options: [
      { value: 'cis_afghanistan', label: 'CIS & Afghanistan', count: 900 },
      { value: 'south_asia', label: 'South Asia', count: 120 },
    ],
  },
];

function renderSidebar(query: TenderQuery) {
  return renderWithIntl(
    <TenderListNavigationProvider query={query}>
      <FacetSidebar groups={GROUPS} labels={{ showMore: 'Show more', showLess: 'Show less' }} />
    </TenderListNavigationProvider>,
  );
}

describe('FacetSidebar', () => {
  beforeEach(() => {
    routerPush.mockClear();
  });

  it('shows the counts in the locale format', () => {
    renderSidebar(EMPTY_TENDER_QUERY);
    expect(screen.getByText('1,204')).toBeTruthy();
  });

  it('navigates to the filtered list, back on page 1, keeping the scroll position', () => {
    renderSidebar({ ...EMPTY_TENDER_QUERY, stage: ['open'], page: 4 });
    fireEvent.click(screen.getByRole('checkbox', { name: /World Bank/ }));
    expect(routerPush).toHaveBeenCalledWith('/tenders?source=worldbank&stage=open', {
      scroll: false,
    });
  });

  it('replaces the value of a one-value group instead of adding to it', () => {
    renderSidebar({ ...EMPTY_TENDER_QUERY, countryGroup: 'cis_afghanistan' });
    fireEvent.click(screen.getByRole('checkbox', { name: /South Asia/ }));
    expect(routerPush).toHaveBeenCalledWith('/tenders?countryGroup=south_asia', { scroll: false });
  });

  it('clears a filter when its option is unchecked', () => {
    renderSidebar({ ...EMPTY_TENDER_QUERY, countryGroup: 'cis_afghanistan' });
    fireEvent.click(screen.getByRole('checkbox', { name: /CIS & Afghanistan/ }));
    expect(routerPush).toHaveBeenCalledWith('/tenders', { scroll: false });
  });
});
