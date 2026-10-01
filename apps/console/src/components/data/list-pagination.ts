'use client';

import { MAX_PAGE, MAX_PAGE_SIZE } from '@pintell/contracts';
import type { DataTablePagination } from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { useFormat } from '@/lib/format/use-format';
import type { ParamCodec } from '@/lib/url-state/params';

export interface PageInfo {
  page: number;
  pageSize: number;
  total: number;
  totalIsEstimate: boolean;
  /** Rows on the current page. */
  count: number;
}

/** Page sizes offered under console lists; the API serves at most `MAX_PAGE_SIZE`. */
export const PAGE_SIZE_OPTIONS: readonly number[] = [10, 20, MAX_PAGE_SIZE];

/** The `size` URL parameter: only the offered sizes, so a hand-edited value falls back to the default. */
export const pageSizeParam: ParamCodec<number> = {
  parse: (raw) => PAGE_SIZE_OPTIONS.find((size) => String(size) === raw),
};

/** Pages the API will serve: the count of pages, capped at its depth limit. */
export function totalPages(total: number, pageSize: number): number {
  return Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / pageSize)));
}

/**
 * DataTable pagination wired to a page-number callback, plus the "Rows 21–40 of 340"
 * summary line. With `onPageSizeChange` the footer also offers a page size (and stays
 * visible on a single page); without it a single page has no pagination.
 */
export function useListPagination(
  info: PageInfo | undefined,
  onPageChange: (page: number) => void,
  onPageSizeChange?: (pageSize: number) => void,
): { pagination: DataTablePagination | undefined; summary: string | undefined } {
  const tPage = useTranslations('common.pagination');
  const tList = useTranslations('consoleLayout.list');
  const format = useFormat();
  if (info === undefined) {
    return { pagination: undefined, summary: undefined };
  }
  const pages = totalPages(info.total, info.pageSize);
  const from = info.count === 0 ? 0 : (info.page - 1) * info.pageSize + 1;
  const to = (info.page - 1) * info.pageSize + info.count;
  const values = {
    from: format.number(from),
    to: format.number(to),
    total: format.number(info.total),
  };
  return {
    pagination:
      pages > 1 || (onPageSizeChange !== undefined && info.total > 0)
        ? {
            page: info.page,
            totalPages: pages,
            onPageChange,
            formatNumber: format.number,
            pageSize: info.pageSize,
            pageSizeOptions: PAGE_SIZE_OPTIONS,
            onPageSizeChange,
            labels: {
              navigation: tPage('label'),
              previous: tPage('previous'),
              next: tPage('next'),
              page: (page) => tPage('page', { page }),
              rowsPerPage: tList('rowsPerPage'),
            },
          }
        : undefined,
    summary:
      info.count === 0
        ? undefined
        : info.totalIsEstimate
          ? tList('rangeEstimate', values)
          : tList('range', values),
  };
}
