'use client';

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn.js';
import { Skeleton } from '../../ui/skeleton.js';
import {
  rowActionsColumn,
  selectionColumn,
  type DataTableRowActions,
  type DataTableSelection,
} from './data-table-columns.js';
import { DataTableFooter, type DataTablePagination } from './data-table-footer.js';
import {
  ALIGN_CLASSES,
  CELL_DENSITY,
  type DataTableAlign,
  type DataTableDensity,
} from './data-table-styles.js';
import { SortableHeader } from './sortable-header.js';

declare module '@tanstack/react-table' {
  // Declaration merging must repeat the library's type parameters exactly.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Classes for the header cell (width, alignment). */
    headerClassName?: string;
    /** Classes for every body cell of the column. */
    cellClassName?: string;
    /** Alignment of the header and the cells; `end` for figures. */
    align?: DataTableAlign;
  }
}

export type { DataTablePagination, DataTablePaginationLabels } from './data-table-footer.js';
export type { DataTableRowActions, DataTableSelection } from './data-table-columns.js';
export type { DataTableAlign, DataTableDensity } from './data-table-styles.js';

export interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  /** The rows of the current page, already sorted and sliced by the server. */
  data: TData[];
  getRowId?: (row: TData, index: number) => string;
  /** Controlled sort state. Sorting is enabled only when `onSortingChange` is given. */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /** Controlled pagination rendered under the table. */
  pagination?: DataTablePagination;
  /** A leading checkbox column; needs `getRowId`. */
  selection?: DataTableSelection<TData>;
  /** A trailing "…" menu per row. */
  rowActions?: DataTableRowActions<TData>;
  /** Row height; `compact` by default. */
  density?: DataTableDensity;
  /**
   * Caps the body height (a CSS length) and scrolls inside it with the header pinned.
   * Without it the table grows with its rows and the page scrolls.
   */
  maxHeight?: string;
  loading?: boolean;
  /** Announced to screen readers while `loading`, e.g. "Loading results". */
  loadingLabel?: string;
  /** Placeholder rows shown while loading with no data. */
  skeletonRows?: number;
  /** Shown in place of rows when the table is empty and not loading. */
  emptyState?: ReactNode;
  /** Visually hidden table caption (accessible name). */
  caption?: string;
  /** Range text of the footer, e.g. "Rows 1–20 of 340". */
  summary?: ReactNode;
  className?: string;
}

const NO_SORTING: SortingState = [];

/** Skeleton bars vary in width by column so the placeholder reads as a table. */
const SKELETON_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3', 'w-2/5'] as const;

/**
 * Server-driven data table (console lists) in ReUI data-grid's visual language. The page
 * of rows, its sort, its page number and the selection all come from props, so the URL
 * or the query cache stays the single source of truth.
 */
export function DataTable<TData, TValue>({
  columns,
  data,
  getRowId,
  sorting = NO_SORTING,
  onSortingChange,
  pagination,
  selection,
  rowActions,
  density = 'compact',
  maxHeight,
  loading = false,
  loadingLabel,
  skeletonRows = 8,
  emptyState,
  caption,
  summary,
  className,
}: DataTableProps<TData, TValue>) {
  const pageIds = selection
    ? data.map((row, index) => getRowId?.(row, index) ?? String(index))
    : [];
  const allColumns: ColumnDef<TData, TValue>[] = [
    ...(selection ? [selectionColumn<TData, TValue>(selection, pageIds)] : []),
    ...columns,
    ...(rowActions ? [rowActionsColumn<TData, TValue>(rowActions)] : []),
  ];
  // TanStack Table returns fresh functions each render by design; this component
  // does not memoise anything derived from the table instance.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: allColumns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: true,
    manualPagination: true,
    enableSorting: onSortingChange !== undefined,
    state: { sorting },
    onSortingChange: (updater) => {
      onSortingChange?.(typeof updater === 'function' ? updater(sorting) : updater);
    },
  });

  const rows = table.getRowModel().rows;
  const leafColumns = table.getVisibleLeafColumns();
  const showSkeleton = loading && rows.length === 0;
  const sticky = maxHeight !== undefined;
  const cellClasses = cn('border-b align-middle', CELL_DENSITY[density]);

  return (
    <div
      data-slot="data-table"
      data-density={density}
      className={cn(
        'bg-card text-card-foreground relative overflow-hidden rounded-lg border',
        className,
      )}
    >
      {loading && loadingLabel ? (
        <p role="status" className="sr-only">
          {loadingLabel}
        </p>
      ) : null}
      <div
        data-slot="data-table-viewport"
        className={cn('relative w-full overflow-x-auto', sticky && 'overflow-y-auto')}
        style={sticky ? { maxHeight } : undefined}
      >
        <table
          data-slot="table"
          aria-busy={loading}
          className="w-full caption-bottom border-separate border-spacing-0 text-sm tabular-nums"
        >
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead data-slot="table-header">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <SortableHeader
                    key={header.id}
                    header={header}
                    density={density}
                    sticky={sticky}
                  />
                ))}
              </tr>
            ))}
          </thead>
          <tbody
            data-slot="table-body"
            className={cn(
              '[&>tr:last-child>td]:border-b-0',
              loading && rows.length > 0 && 'opacity-60 transition-opacity',
            )}
          >
            {showSkeleton
              ? Array.from({ length: skeletonRows }, (_, index) => (
                  <tr key={`skeleton-${String(index)}`}>
                    {leafColumns.map((column, columnIndex) => (
                      <td key={column.id} className={cellClasses}>
                        <Skeleton
                          className={cn(
                            'h-4 max-w-48',
                            SKELETON_WIDTHS[(index + columnIndex) % SKELETON_WIDTHS.length],
                          )}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!loading && rows.length === 0 ? (
              <tr>
                <td
                  colSpan={leafColumns.length}
                  className="px-6 py-8 [&_[data-slot=empty-state]]:border-0 [&_[data-slot=empty-state]]:bg-transparent [&_[data-slot=empty-state]]:shadow-none"
                >
                  {emptyState}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => {
              const selected = selection?.selected.has(row.id) === true;
              return (
                <tr
                  key={row.id}
                  data-slot="table-row"
                  data-state={selected ? 'selected' : undefined}
                  className="hover:bg-muted/50 data-[state=selected]:bg-accent/70 transition-colors"
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    return (
                      <td
                        key={cell.id}
                        className={cn(
                          cellClasses,
                          ALIGN_CLASSES[meta?.align ?? 'start'],
                          meta?.cellClassName,
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pagination || summary ? <DataTableFooter pagination={pagination} summary={summary} /> : null}
    </div>
  );
}
