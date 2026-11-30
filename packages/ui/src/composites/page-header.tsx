import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export interface PageHeaderProps extends Omit<ComponentProps<'header'>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  /** A `Breadcrumb` trail shown above the title. */
  breadcrumb?: ReactNode;
  /** A short uppercase label above the title (section or record type). */
  eyebrow?: ReactNode;
  /** Buttons to the right of the title once the header is wide enough, below it before. */
  actions?: ReactNode;
  /** Badges or meta facts under the title (stage, source, dates). */
  meta?: ReactNode;
  /** Live figures under the header (a row of `StatTile`s). */
  stats?: ReactNode;
  /**
   * `plain` sits on the page background; `band` is the full-width header of
   * detail pages on the base surface with a hairline rule under it, its content
   * aligned to the page container.
   */
  variant?: 'plain' | 'band';
  /** Overrides the title's size, for records whose titles run long. */
  titleClassName?: string;
}

/** Page title block: breadcrumb, eyebrow, `h1`, description, meta row, actions and stats. */
export function PageHeader({
  title,
  description,
  breadcrumb,
  eyebrow,
  actions,
  meta,
  stats,
  variant = 'plain',
  titleClassName,
  className,
  ...props
}: PageHeaderProps) {
  const band = variant === 'band';
  return (
    <header
      data-slot="page-header"
      data-variant={variant}
      className={cn('@container/page-header', band && 'bg-background border-b', className)}
      {...props}
    >
      <div
        className={cn(
          'max-w-page mx-auto flex w-full flex-col gap-3',
          band ? 'px-4 py-7 sm:px-6 lg:py-9' : 'pb-5',
        )}
      >
        {breadcrumb}
        <div className="flex flex-col gap-4 @4xl/page-header:flex-row @4xl/page-header:items-start @4xl/page-header:justify-between @4xl/page-header:gap-8">
          <div className="flex min-w-0 flex-col gap-2">
            {eyebrow ? (
              <p
                data-slot="page-header-eyebrow"
                className={cn(
                  'text-xs font-semibold tracking-[0.06em] uppercase',
                  'text-muted-foreground',
                )}
              >
                {eyebrow}
              </p>
            ) : null}
            <h1
              className={cn(
                'font-display text-heading leading-[1.1] font-bold tracking-[-0.03em] text-balance',
                band ? 'text-[1.625rem] sm:text-[2.125rem]' : 'text-[1.875rem] sm:text-[2.5rem]',
                titleClassName,
              )}
            >
              {title}
            </h1>
            {description ? (
              <div
                className={cn('text-muted-foreground max-w-3xl text-[0.9375rem] leading-relaxed')}
              >
                {description}
              </div>
            ) : null}
            {meta ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">{meta}</div>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
          ) : null}
        </div>
        {stats ? <div className="mt-3">{stats}</div> : null}
      </div>
    </header>
  );
}
