import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithIntl as renderIntl } from '@/testing/render';

import { SearchList } from './search-list';
import { SearchPosition } from './search-position';
import { POSITION } from './testing/position-fixtures';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));
vi.mock('@/lib/api/browser', () => import('@/testing/api-stub'));

/** The evidence check under a position asks the API through a query client. */
function renderWithIntl(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return renderIntl(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('SearchPosition', () => {
  it('shows what the document says of the position: code, points, months and requirements', () => {
    renderWithIntl(<SearchPosition searchId="es_1" position={POSITION} />);
    expect(screen.getByRole('heading', { name: POSITION.title })).toBeTruthy();
    expect(screen.getByText('K-1')).toBeTruthy();
    expect(screen.getByText('Key expert')).toBeTruthy();
    expect(screen.getByText('Team leader')).toBeTruthy();
    expect(screen.getByText('30 pts')).toBeTruthy();
    expect(screen.getByText('22.5 person-months')).toBeTruthy();
    expect(
      screen.getByText(
        '15 years in total · 10 years in the specific field · 2 similar assignments of at least 2 years each',
      ),
    ).toBeTruthy();
    expect(screen.getByText('MSc in Civil Engineering')).toBeTruthy();
    expect(screen.getByText(POSITION.evidenceQuote)).toBeTruthy();
  });

  it('lists the best-fitting experts with what was checked, and where they were searched', () => {
    renderWithIntl(<SearchPosition searchId="es_1" position={POSITION} />);
    expect(
      screen.getByText(/Searched in the category “Team Leader \/ Project Manager”/u),
    ).toBeTruthy();
    expect(screen.getByText(/137 experts considered/u)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse the category' }).getAttribute('href')).toBe(
      '/experts?category=cat_1',
    );
    const [confirmed, headline] = screen.getAllByRole('article').slice(1);
    if (confirmed === undefined || headline === undefined) {
      throw new Error('expected two matches');
    }
    expect(within(confirmed).getByRole('link', { name: 'Dilnoza Rahimova' })).toBeTruthy();
    expect(within(confirmed).getByText('Fit 100%')).toBeTruthy();
    expect(within(confirmed).getByText('Experience: meets')).toBeTruthy();
    expect(within(confirmed).getByText('Degree: not stated')).toBeTruthy();
    // Years and assignments are shown beside the ones asked, a welcome factor as such.
    expect(within(confirmed).getByText('In the specialty: 7 years of 10 asked')).toBeTruthy();
    expect(within(confirmed).getByText('Similar assignments: 3 of 2 asked')).toBeTruthy();
    expect(within(confirmed).getByText('Languages (preferred): meets')).toBeTruthy();
    // The words of the profile a factor rests on are there to hover.
    expect(
      within(confirmed).getByText('Role: meets').closest('[title]')?.getAttribute('title'),
    ).toBe('Team Leader, road supervision');
    expect(
      within(confirmed).getByText('The profile speaks to 60% of what the position asks.'),
    ).toBeTruthy();
    expect(within(confirmed).getByText('18 years')).toBeTruthy();
    // Nothing of the profile could be checked: a suggestion by category, never "Fit 0%".
    expect(within(headline).getByText('By category only')).toBeTruthy();
    expect(within(headline).queryByText(/Fit/u)).toBeNull();
  });

  it('says so when the directory has no category for the position', () => {
    renderWithIntl(
      <SearchPosition
        searchId="es_1"
        position={{ ...POSITION, title: 'Land Surveyor', seat: null, matches: [], candidates: 0 }}
      />,
    );
    expect(screen.getByText(/no category for this position yet/u)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Browse the category' })).toBeNull();
  });

  it('says what a second reading of a scan found, and nothing for a file with its own text', () => {
    const { unmount } = renderWithIntl(<SearchPosition searchId="es_1" position={POSITION} />);
    expect(screen.queryByText(/second reading/u)).toBeNull();
    unmount();
    const confirmed = renderWithIntl(
      <SearchPosition searchId="es_1" position={{ ...POSITION, scanCheck: 'confirmed' }} />,
    );
    expect(screen.getByText('A second reading of the scan gives the same text.')).toBeTruthy();
    confirmed.unmount();
    const differs = renderWithIntl(
      <SearchPosition searchId="es_1" position={{ ...POSITION, scanCheck: 'differs' }} />,
    );
    expect(screen.getByText(/gives different words here/u)).toBeTruthy();
    differs.unmount();
    renderWithIntl(
      <SearchPosition searchId="es_1" position={{ ...POSITION, scanCheck: 'unchecked' }} />,
    );
    expect(screen.getByText('Not checked by a second reading of the scan.')).toBeTruthy();
  });
});

describe('SearchList', () => {
  it('links each search to its page with where it stands', () => {
    renderWithIntl(
      <SearchList
        searches={[
          {
            id: 'es_1',
            title: 'RFP Supervision',
            filename: 'RFP Supervision.pdf',
            state: 'ready',
            failureCode: null,
            positionsFound: 24,
            createdAt: '2026-11-14T10:00:00.000Z',
          },
          {
            id: 'es_2',
            title: 'TOR Design',
            filename: 'TOR Design.docx',
            state: 'reading',
            failureCode: null,
            positionsFound: 0,
            createdAt: '2026-11-13T10:00:00.000Z',
          },
        ]}
      />,
    );
    const ready = screen.getByRole('link', { name: /RFP Supervision/u });
    expect(ready.getAttribute('href')).toBe('/experts/searches/es_1');
    expect(within(ready).getByText(/24 positions/u)).toBeTruthy();
    expect(within(ready).getByText('Ready')).toBeTruthy();
    const reading = screen.getByRole('link', { name: /TOR Design/u });
    expect(within(reading).getByText('Reading the positions')).toBeTruthy();
    expect(within(reading).queryByText(/d+ positions/u)).toBeNull();
  });

  it('says there is nothing yet', () => {
    renderWithIntl(<SearchList searches={[]} />);
    expect(screen.getByText('No documents uploaded yet.')).toBeTruthy();
  });
});
