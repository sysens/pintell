'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { EllipsisIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../../ui/button.js';
import { Checkbox } from '../../ui/checkbox.js';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../../ui/dropdown-menu.js';
import { CONTROL_COLUMN } from './data-table-styles.js';

/**
 * Ticked rows of the current page, by row id (`getRowId`). The set is owned by the
 * caller, so a selection can survive a refetch or be cleared after a bulk action.
 */
export interface DataTableSelection<TData> {
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: ReadonlySet<string>) => void;
  labels: {
    /** Accessible name of the header box, e.g. "Select all rows on this page". */
    page: string;
    /** Accessible name of a row box, e.g. `(row) => \`Select ${row.name}\``. */
    row: (row: TData) => string;
  };
}

/** A trailing "…" menu per row for secondary actions. */
export interface DataTableRowActions<TData> {
  /** Visually hidden column header, e.g. "Actions". */
  header: string;
  /** Accessible name of the menu button, e.g. `(row) => \`Actions for ${row.name}\``. */
  label: (row: TData) => string;
  /** `DropdownMenuItem`s for the row; null hides the button on that row. */
  render: (row: TData) => ReactNode;
}

export const SELECT_COLUMN_ID = '__select';
export const ACTIONS_COLUMN_ID = '__actions';

export function selectionColumn<TData, TValue>(
  selection: DataTableSelection<TData>,
  pageIds: readonly string[],
): ColumnDef<TData, TValue> {
  const ticked = pageIds.filter((id) => selection.selected.has(id)).length;
  const pageState: boolean | 'indeterminate' =
    pageIds.length > 0 && ticked === pageIds.length ? true : ticked > 0 ? 'indeterminate' : false;
  return {
    id: SELECT_COLUMN_ID,
    enableSorting: false,
    meta: { headerClassName: CONTROL_COLUMN, cellClassName: CONTROL_COLUMN },
    header: () => (
      <Checkbox
        aria-label={selection.labels.page}
        checked={pageState}
        disabled={pageIds.length === 0}
        className="align-middle"
        onCheckedChange={(checked) => {
          const next = new Set(selection.selected);
          for (const id of pageIds) {
            if (checked === true) {
              next.add(id);
            } else {
              next.delete(id);
            }
          }
          selection.onSelectedChange(next);
        }}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={selection.labels.row(row.original)}
        checked={selection.selected.has(row.id)}
        className="align-middle"
        onCheckedChange={(checked) => {
          const next = new Set(selection.selected);
          if (checked === true) {
            next.add(row.id);
          } else {
            next.delete(row.id);
          }
          selection.onSelectedChange(next);
        }}
      />
    ),
  };
}

export function rowActionsColumn<TData, TValue>(
  actions: DataTableRowActions<TData>,
): ColumnDef<TData, TValue> {
  return {
    id: ACTIONS_COLUMN_ID,
    enableSorting: false,
    meta: { align: 'end', headerClassName: CONTROL_COLUMN, cellClassName: CONTROL_COLUMN },
    header: () => <span className="sr-only">{actions.header}</span>,
    cell: ({ row }) => {
      const items = actions.render(row.original);
      if (items === null) {
        return null;
      }
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={actions.label(row.original)}
              className="text-muted-foreground data-[state=open]:bg-accent -my-1 size-7"
            >
              <EllipsisIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            {items}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  };
}
