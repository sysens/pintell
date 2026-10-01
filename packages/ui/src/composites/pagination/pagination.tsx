import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn.js';
import { pageWindow } from './page-window.js';

export interface PaginationLabels {
  /** Name of the navigation landmark, e.g. "Pages". */
  navigation: string;
  previous: string;
  next: string;
  /** Accessible name of a page control, e.g. `(n) => \`Page ${n}\``. */
  page: (page: number) => string;
  /**
   * Where the reader is, from the formatted page and total, e.g. "Page 3 of 42".
   * When given, small screens show it between previous and next instead of
   * the page numbers.
   */
  position?: (page: string, total: string) => string;
}

/** Props handed to `renderLink`; spread them onto the router's link component. */
export interface PaginationLinkProps {
  href: string;
  page: number;
  className: string;
  'aria-label': string;
  rel?: 'prev' | 'next';
  children: ReactNode;
}

interface PaginationBaseProps {
  /** Current page, 1-based. */
  page: number;
  totalPages: number;
  labels: PaginationLabels;
  /** Locale-aware numerals; defaults to plain digits. */
  formatNumber?: (value: number) => string;
  /** Pages shown on each side of the current one. */
  siblings?: number;
  /** Record range shown at the start of the bar, e.g. "21–40 of 1,204". */
  info?: ReactNode;
  className?: string;
}

/**
 * Link mode (`getHref`, optional `renderLink` for Next `Link`) keeps pages
 * crawlable and works without JavaScript; button mode (`onPageChange`) is for
 * client-side state such as console tables.
 */
export type PaginationProps = PaginationBaseProps &
  (
    | {
        getHref: (page: number) => string;
        renderLink?: (props: PaginationLinkProps) => ReactNode;
        onPageChange?: never;
      }
    | { onPageChange: (page: number) => void; getHref?: never; renderLink?: never }
  );

// ReUI data-grid pagination: ghost square buttons, the current page on the accent fill.
// 44px targets on touch screens, 32px from `sm`.
const itemClasses =
  'inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-sm font-medium tabular-nums transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:min-w-8';
const idleClasses = 'text-muted-foreground hover:bg-accent hover:text-accent-foreground';
const currentClasses =
  'bg-accent text-accent-foreground font-semibold ring-1 ring-border-strong ring-inset';
const disabledClasses = 'text-muted-foreground/60 cursor-not-allowed';

function defaultLink(props: PaginationLinkProps): ReactNode {
  return (
    <a
      href={props.href}
      className={props.className}
      aria-label={props['aria-label']}
      rel={props.rel}
    >
      {props.children}
    </a>
  );
}

/** Numbered pagination with first/last pages, ellipses and previous/next controls. */
export function Pagination(props: PaginationProps) {
  const { page, totalPages, labels, formatNumber = String, siblings = 2, info, className } = props;
  if (totalPages <= 1) {
    return null;
  }
  const current = Math.min(Math.max(page, 1), totalPages);
  const compact = labels.position !== undefined;

  function control(target: number, content: ReactNode, label: string, rel?: 'prev' | 'next') {
    const className = cn(itemClasses, idleClasses, rel && 'px-2.5');
    if (props.getHref) {
      const render = props.renderLink ?? defaultLink;
      return render({
        href: props.getHref(target),
        page: target,
        className,
        'aria-label': label,
        rel,
        children: content,
      });
    }
    const { onPageChange } = props;
    return (
      <button
        type="button"
        className={className}
        aria-label={label}
        onClick={() => {
          onPageChange(target);
        }}
      >
        {content}
      </button>
    );
  }

  function edge(target: number, label: string, rel: 'prev' | 'next', enabled: boolean) {
    const content =
      rel === 'prev' ? (
        <>
          <ChevronLeftIcon className="size-4" aria-hidden="true" />
          <span className={compact ? undefined : 'max-sm:sr-only'}>{label}</span>
        </>
      ) : (
        <>
          <span className={compact ? undefined : 'max-sm:sr-only'}>{label}</span>
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </>
      );
    if (!enabled) {
      return (
        <span aria-disabled="true" className={cn(itemClasses, disabledClasses, 'px-2.5')}>
          {content}
        </span>
      );
    }
    return control(target, content, label, rel);
  }

  return (
    <nav
      data-slot="pagination"
      aria-label={labels.navigation}
      className={cn(
        'flex flex-col items-center gap-2 sm:flex-row sm:justify-between sm:gap-4',
        info ? undefined : 'sm:justify-center',
        className,
      )}
    >
      {info ? (
        <p className="text-muted-foreground order-2 text-sm tabular-nums sm:order-1">{info}</p>
      ) : null}
      <div className="order-1 flex w-full items-center justify-between gap-1 sm:order-2 sm:w-auto sm:justify-end">
        {edge(current - 1, labels.previous, 'prev', current > 1)}
        {labels.position ? (
          <span className="text-foreground text-sm font-medium tabular-nums sm:hidden">
            {labels.position(formatNumber(current), formatNumber(totalPages))}
          </span>
        ) : null}
        <ul className={cn('flex flex-wrap items-center gap-1', compact && 'max-sm:hidden')}>
          {pageWindow(current, totalPages, siblings).map((item, index) =>
            item === 'gap' ? (
              <li
                key={`gap-${String(index)}`}
                aria-hidden="true"
                className="text-muted-foreground px-1 text-sm"
              >
                &hellip;
              </li>
            ) : (
              <li key={item}>
                {item === current ? (
                  <span aria-current="page" className={cn(itemClasses, currentClasses)}>
                    <span className="sr-only">{labels.page(item)}</span>
                    <span aria-hidden="true">{formatNumber(item)}</span>
                  </span>
                ) : (
                  control(item, formatNumber(item), labels.page(item))
                )}
              </li>
            ),
          )}
        </ul>
        {edge(current + 1, labels.next, 'next', current < totalPages)}
      </div>
    </nav>
  );
}
