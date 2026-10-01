import { cn } from '@pintell/ui';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';

/**
 * The bar over a result list: how many records the view holds (the section's
 * heading, so a screen reader lands on the count) and the view's controls.
 */
export function ResultsBar({
  id,
  heading,
  count,
  controls,
  live = false,
}: {
  /** Id of the heading, for the results section's `aria-labelledby`. */
  id: string;
  /** What the records are, for screen readers ("Contracts"). */
  heading: string;
  /** The count as a sentence ("1,204 contracts"). */
  count: string;
  controls?: ReactNode;
  /** Announce the count politely when filters change without a page load. */
  live?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2
        id={id}
        aria-live={live ? 'polite' : undefined}
        aria-atomic={live ? true : undefined}
        className="text-heading text-base font-semibold tabular-nums"
      >
        <span className="sr-only">{heading}: </span>
        {count}
      </h2>
      {controls}
    </div>
  );
}

export interface SegmentedLinkOption {
  key: string;
  label: string;
  href: string;
  active: boolean;
}

/** A one-of-many choice (an order, a role) as a segmented row of links: crawlable, no JavaScript. */
export function SegmentedLinks({
  label,
  options,
}: {
  label: string;
  options: readonly SegmentedLinkOption[];
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="text-muted-foreground text-xs font-medium">
        {label}
      </span>
      <ul className="bg-muted/60 flex flex-wrap gap-0.5 rounded-md border p-0.5">
        {options.map((option) => (
          <li key={option.key}>
            <Link
              href={option.href}
              scroll={false}
              aria-current={option.active ? 'true' : undefined}
              className={cn(
                'focus-visible:ring-ring inline-flex h-9 items-center rounded-sm px-2.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 sm:h-7',
                option.active
                  ? 'bg-background text-foreground ring-border ring-1'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {option.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
