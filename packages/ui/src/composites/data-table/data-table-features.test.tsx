import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';

import { DropdownMenuItem } from '../../ui/dropdown-menu.js';
import { DataTable } from './data-table.js';

interface Row {
  id: string;
  name: string;
  members: number;
}

const COLUMNS: ColumnDef<Row>[] = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'members', header: 'Members', meta: { align: 'end' } },
];

const ROWS: Row[] = [
  { id: 'a', name: 'Acme', members: 12 },
  { id: 'b', name: 'Borealis', members: 3 },
];

const labels = {
  navigation: 'Pages',
  previous: 'Previous',
  next: 'Next',
  page: (page: number) => `Page ${String(page)}`,
  rowsPerPage: 'Rows per page',
};

function selectionOf(selected: ReadonlySet<string>, onSelectedChange = vi.fn()) {
  return {
    selected,
    onSelectedChange,
    labels: { page: 'Select page', row: (row: Row) => `Select ${row.name}` },
  };
}

describe('DataTable features', () => {
  it('right-aligns end columns in the header and the cells', () => {
    render(<DataTable columns={COLUMNS} data={ROWS} getRowId={(row) => row.id} />);
    expect(screen.getByRole('columnheader', { name: 'Members' }).className).toContain('text-right');
    expect(screen.getByRole('cell', { name: '12' }).className).toContain('text-right');
  });

  it('ticks rows and the whole page through the selection column', () => {
    const onSelectedChange = vi.fn();
    const { rerender } = render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(row) => row.id}
        selection={selectionOf(new Set(), onSelectedChange)}
      />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Borealis' }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(new Set(['b']));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select page' }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(new Set(['a', 'b']));

    rerender(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(row) => row.id}
        selection={selectionOf(new Set(['a']), onSelectedChange)}
      />,
    );
    expect(screen.getByRole('checkbox', { name: 'Select page' }).getAttribute('data-state')).toBe(
      'indeterminate',
    );
    const acme = screen.getByRole('checkbox', { name: 'Select Acme' }).closest('tr');
    expect(acme?.getAttribute('data-state')).toBe('selected');
  });

  it('keeps rows of other pages when the page box is cleared', () => {
    const onSelectedChange = vi.fn();
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(row) => row.id}
        selection={selectionOf(new Set(['a', 'b', 'elsewhere']), onSelectedChange)}
      />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select page' }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(new Set(['elsewhere']));
  });

  it('adds a named row menu, hidden on rows without actions', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        getRowId={(row) => row.id}
        rowActions={{
          header: 'Actions',
          label: (row) => `Actions for ${row.name}`,
          render: (row) =>
            row.id === 'a' ? <DropdownMenuItem>Open {row.name}</DropdownMenuItem> : null,
        }}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Actions for Acme' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Actions for Borealis' })).toBeNull();
  });

  it('lays out the footer with the page-size select, the range and the pager', () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        summary="Rows 21–40 of 80"
        pagination={{
          page: 2,
          totalPages: 4,
          onPageChange,
          labels,
          pageSize: 20,
          onPageSizeChange: vi.fn(),
        }}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeTruthy();
    const pages = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(pages).getByText('Page 2').closest('[aria-current]')).toBeTruthy();
    fireEvent.click(within(pages).getByRole('button', { name: 'Previous' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.click(within(pages).getByRole('button', { name: 'Page 4' }));
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('disables the edge controls on the first page', () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        pagination={{ page: 1, totalPages: 3, onPageChange: vi.fn(), labels }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Previous' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', false);
  });

  it('pins the header when the body height is capped', () => {
    render(<DataTable columns={COLUMNS} data={ROWS} maxHeight="20rem" />);
    expect(screen.getByRole('columnheader', { name: 'Name' }).className).toContain('sticky');
  });
});
