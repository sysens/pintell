import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { DataTable } from './data-table.js';

interface Row {
  id: string;
  name: string;
  country: string;
}

const COLUMNS: ColumnDef<Row>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'country', header: 'Country', enableSorting: false },
];

const ROWS: Row[] = [
  { id: 'a', name: 'Acme', country: 'Uzbekistan' },
  { id: 'b', name: 'Borealis', country: 'Kazakhstan' },
];

const paginationLabels = {
  navigation: 'Pages',
  previous: 'Previous',
  next: 'Next',
  page: (page: number) => `Page ${String(page)}`,
};

describe('DataTable', () => {
  it('renders headers and the given rows', () => {
    render(<DataTable columns={COLUMNS} data={ROWS} caption="Companies" />);
    const table = screen.getByRole('table', { name: 'Companies' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('Borealis')).toBeTruthy();
  });

  it('reports sort changes and exposes the sort state on the header cell', () => {
    const onSortingChange = vi.fn();
    const { rerender } = render(
      <DataTable columns={COLUMNS} data={ROWS} sorting={[]} onSortingChange={onSortingChange} />,
    );
    expect(screen.queryByRole('button', { name: 'Country' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenCalledWith([{ id: 'name', desc: false }]);

    rerender(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        sorting={[{ id: 'name', desc: true }]}
        onSortingChange={onSortingChange}
      />,
    );
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header.getAttribute('aria-sort')).toBe('descending');
  });

  it('shows skeleton rows while loading without data', () => {
    render(
      <DataTable columns={COLUMNS} data={[]} loading skeletonRows={3} loadingLabel="Loading" />,
    );
    expect(screen.getByRole('status').textContent).toBe('Loading');
    expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('true');
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('shows the empty state when there are no rows', () => {
    render(<DataTable columns={COLUMNS} data={[]} emptyState={<p>No companies</p>} />);
    expect(screen.getByText('No companies')).toBeTruthy();
  });

  it('renders controlled pagination under the table', () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        pagination={{ page: 1, totalPages: 4, onPageChange, labels: paginationLabels }}
        summary="1-2 of 8"
      />,
    );
    expect(screen.getByText('1-2 of 8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
