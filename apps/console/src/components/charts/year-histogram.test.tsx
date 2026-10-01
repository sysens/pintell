import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  continuousYears,
  niceTicks,
  YearHistogram,
  type YearHistogramLabels,
} from './year-histogram';

const LABELS: YearHistogramLabels = {
  title: 'Notices by publication year',
  summary: '3 years from 2019 to 2021; the busiest is 2021.',
  year: 'Year',
  count: 'Notices',
  bar: (year, count) => `${String(year)}: ${String(count)} notices`,
  empty: 'No dated notices yet.',
};

const DATA = [
  { year: 2021, count: 1250 },
  { year: 2019, count: 40 },
];

function renderChart(data = DATA) {
  return render(
    <YearHistogram data={data} labels={LABELS} formatNumber={(value) => value.toString()} />,
  );
}

describe('YearHistogram', () => {
  it('is an image named by its title and described by its summary', () => {
    renderChart();
    const chart = screen.getByRole('img', { name: LABELS.title });
    expect(chart.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText(LABELS.summary).tagName.toLowerCase()).toBe('desc');
  });

  it('draws one bar per year, filling gaps with zero, each with a tooltip', () => {
    const { container } = renderChart();
    const bars = [...container.querySelectorAll('g[data-year] > title')].map(
      (title) => title.textContent,
    );
    expect(bars).toEqual(['2019: 40 notices', '2020: 0 notices', '2021: 1250 notices']);
  });

  it('gives assistive technology the same numbers as a table', () => {
    renderChart();
    const table = screen.getByRole('table', { name: LABELS.title });
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(within(table).getByRole('rowheader', { name: '2021' })).toBeTruthy();
    expect(within(table).getByRole('cell', { name: '1250' })).toBeTruthy();
  });

  it('says so when there is nothing to draw', () => {
    renderChart([]);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(LABELS.empty)).toBeTruthy();
  });
});

describe('chart helpers', () => {
  it('rounds axis steps up to the maximum', () => {
    expect(niceTicks(95)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(1250)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(0)).toEqual([0]);
  });

  it('orders years and fills the gaps', () => {
    expect(
      continuousYears([
        { year: 2003, count: 2 },
        { year: 2001, count: 1 },
      ]),
    ).toEqual([
      { year: 2001, count: 1 },
      { year: 2002, count: 0 },
      { year: 2003, count: 2 },
    ]);
  });
});
