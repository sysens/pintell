'use client';

import { flexRender, type Header } from '@tanstack/react-table';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react';

import { cn } from '../../lib/cn.js';
import {
  ALIGN_CLASSES,
  HEAD_CLASSES,
  HEAD_DENSITY,
  type DataTableDensity,
} from './data-table-styles.js';

type AriaSort = 'ascending' | 'descending' | 'none';

function ariaSort(direction: false | 'asc' | 'desc'): AriaSort {
  if (direction === 'asc') {
    return 'ascending';
  }
  if (direction === 'desc') {
    return 'descending';
  }
  return 'none';
}

function SortIcon({ direction }: { direction: false | 'asc' | 'desc' }) {
  if (direction === 'asc') {
    return <ArrowUpIcon aria-hidden="true" className="size-3.5" />;
  }
  if (direction === 'desc') {
    return <ArrowDownIcon aria-hidden="true" className="size-3.5" />;
  }
  return <ChevronsUpDownIcon aria-hidden="true" className="size-3.5 opacity-60" />;
}

/**
 * Header cell. Sortable columns render a button that cycles the sort; the current
 * direction is exposed with `aria-sort` on the cell, which is what screen readers
 * announce for sortable tables. Right-aligned (numeric) columns put the indicator
 * before the label so the label stays flush with the figures under it.
 */
export function SortableHeader<TData, TValue>({
  header,
  density,
  sticky,
}: {
  header: Header<TData, TValue>;
  density: DataTableDensity;
  sticky: boolean;
}) {
  const { column } = header;
  const meta = column.columnDef.meta;
  const align = meta?.align ?? 'start';
  const canSort = column.getCanSort();
  const direction = column.getIsSorted();
  const content = header.isPlaceholder
    ? null
    : flexRender(column.columnDef.header, header.getContext());

  return (
    <th
      scope="col"
      colSpan={header.colSpan}
      aria-sort={canSort ? ariaSort(direction) : undefined}
      className={cn(
        HEAD_CLASSES,
        HEAD_DENSITY[density],
        ALIGN_CLASSES[align],
        sticky && 'sticky top-0 z-10',
        meta?.headerClassName,
      )}
    >
      {canSort && !header.isPlaceholder ? (
        <button
          type="button"
          onClick={column.getToggleSortingHandler()}
          className={cn(
            'hover:bg-muted hover:text-foreground focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-md px-2 tracking-[inherit] uppercase transition-colors outline-none focus-visible:ring-2',
            align === 'end' ? '-me-2 flex-row-reverse' : '-ms-2',
            direction && 'text-foreground',
          )}
        >
          {content}
          <SortIcon direction={direction} />
        </button>
      ) : (
        content
      )}
    </th>
  );
}
