'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { cn } from '../../lib/cn.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select.js';
import { pageWindow } from '../pagination/page-window.js';
import type { PaginationLabels } from '../pagination/pagination.js';

export interface DataTablePaginationLabels extends PaginationLabels {
  /** Visible label of the page-size select, e.g. "Rows per page". */
  rowsPerPage?: string;
}

export interface DataTablePagination {
  /** Current page, 1-based. */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  labels: DataTablePaginationLabels;
  formatNumber?: (value: number) => string;
  /** With `onPageSizeChange` and `labels.rowsPerPage`, shows the page-size select. */
  pageSize?: number;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
}

const DEFAULT_SIZES = [20, 50] as const;

const pageButton =
  'focus-visible:ring-ring inline-flex size-8 items-center justify-center rounded-md text-[0.8125rem] font-medium tabular-nums transition-colors outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-40';

function PageSize({ pagination }: { pagination: DataTablePagination }) {
  const labelId = useId();
  const { pageSize, onPageSizeChange, labels, formatNumber = String } = pagination;
  if (pageSize === undefined || onPageSizeChange === undefined || !labels.rowsPerPage) {
    return null;
  }
  const sizes = pagination.pageSizeOptions ?? DEFAULT_SIZES;
  return (
    <div className="flex items-center gap-2">
      <span id={labelId} className="text-muted-foreground text-[0.8125rem] whitespace-nowrap">
        {labels.rowsPerPage}
      </span>
      <Select
        value={String(pageSize)}
        onValueChange={(value) => {
          onPageSizeChange(Number(value));
        }}
      >
        <SelectTrigger size="sm" aria-labelledby={labelId} className="w-fit gap-1.5 tabular-nums">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {sizes.map((size) => (
            <SelectItem key={size} value={String(size)} className="tabular-nums">
              {formatNumber(size)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function Pager({ pagination }: { pagination: DataTablePagination }) {
  const { page, totalPages, onPageChange, labels, formatNumber = String } = pagination;
  if (totalPages <= 1) {
    return null;
  }
  const current = Math.min(Math.max(page, 1), totalPages);
  return (
    <nav aria-label={labels.navigation} className="flex items-center gap-0.5">
      <button
        type="button"
        aria-label={labels.previous}
        disabled={current <= 1}
        className={cn(pageButton, 'hover:bg-accent text-foreground')}
        onClick={() => {
          onPageChange(current - 1);
        }}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-4" />
      </button>
      <ul className="flex items-center gap-0.5">
        {pageWindow(current, totalPages, 1).map((item, index) =>
          item === 'gap' ? (
            <li
              key={`gap-${String(index)}`}
              aria-hidden="true"
              className="text-muted-foreground w-6 text-center text-sm"
            >
              &hellip;
            </li>
          ) : (
            <li key={item}>
              {item === current ? (
                <span
                  aria-current="page"
                  className={cn(pageButton, 'bg-accent text-accent-foreground font-semibold')}
                >
                  <span className="sr-only">{labels.page(item)}</span>
                  <span aria-hidden="true">{formatNumber(item)}</span>
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={labels.page(item)}
                  className={cn(
                    pageButton,
                    'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                  onClick={() => {
                    onPageChange(item);
                  }}
                >
                  {formatNumber(item)}
                </button>
              )}
            </li>
          ),
        )}
      </ul>
      <button
        type="button"
        aria-label={labels.next}
        disabled={current >= totalPages}
        className={cn(pageButton, 'hover:bg-accent text-foreground')}
        onClick={() => {
          onPageChange(current + 1);
        }}
      >
        <ChevronRightIcon aria-hidden="true" className="size-4" />
      </button>
    </nav>
  );
}

/**
 * The bar under the rows, laid out like ReUI data-grid's: page size on the left, the
 * range ("Rows 21–40 of 340") and the pager on the right. Without a page-size select
 * the range moves left, so the bar never has an empty side.
 */
export function DataTableFooter({
  pagination,
  summary,
}: {
  pagination: DataTablePagination | undefined;
  summary: ReactNode;
}) {
  const sizeSelect = pagination ? <PageSize pagination={pagination} /> : null;
  const range = summary ? (
    <div className="text-muted-foreground text-[0.8125rem] tabular-nums">{summary}</div>
  ) : null;
  const hasSizeSelect =
    pagination?.onPageSizeChange !== undefined &&
    pagination.pageSize !== undefined &&
    Boolean(pagination.labels.rowsPerPage);
  return (
    <div
      data-slot="data-table-footer"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-2"
    >
      {hasSizeSelect ? sizeSelect : range}
      <div className="ms-auto flex flex-wrap items-center gap-x-4 gap-y-2">
        {hasSizeSelect ? range : null}
        {pagination ? <Pager pagination={pagination} /> : null}
      </div>
    </div>
  );
}
