import { CircleAlertIcon, InboxIcon, RefreshCwIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';
import { IconTile } from '../reui/icon-tile.js';
import { Button } from '../ui/button.js';
import { Skeleton } from '../ui/skeleton.js';

const panelClasses =
  'flex flex-col items-center justify-center gap-4 rounded-lg border bg-card px-6 py-12 text-center text-card-foreground';

export interface EmptyStateProps extends Omit<ComponentProps<'div'>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  /** Replaces the default inbox icon. */
  icon?: ReactNode;
  /** A call to action, e.g. a "Clear filters" button. */
  action?: ReactNode;
}

/** Shown when a list or search has no results: what happened and what to do next. */
export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(panelClasses, 'border-border-strong bg-subtle border-dashed', className)}
      {...props}
    >
      <IconTile aria-hidden="true" variant="frame" size="lg" className="text-muted-foreground">
        {icon ?? <InboxIcon />}
      </IconTile>
      <div className="flex max-w-md flex-col gap-1.5">
        <p className="text-heading font-display text-base font-semibold">{title}</p>
        {description ? (
          <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export interface ErrorStateProps extends Omit<ComponentProps<'div'>, 'title'> {
  title: ReactNode;
  /** The translated reason, typically derived from the API error code. */
  description?: ReactNode;
  /** Label of the retry button. The button is shown only with both `retryLabel` and `onRetry`. */
  retryLabel?: string;
  onRetry?: () => void;
  /** The request id or error digest, already labelled ("Reference: …"), for support. */
  reference?: ReactNode;
  /** Further actions beside the retry button (a link home, a contact address). */
  action?: ReactNode;
}

/** Shown when loading failed: what failed, how to retry, the reference. Announced immediately. */
export function ErrorState({
  title,
  description,
  retryLabel,
  onRetry,
  reference,
  action,
  className,
  ...props
}: ErrorStateProps) {
  const retry = retryLabel && onRetry;
  return (
    <div
      data-slot="error-state"
      role="alert"
      className={cn(panelClasses, 'border-destructive/25', className)}
      {...props}
    >
      <IconTile aria-hidden="true" variant="soft" size="lg" className="text-destructive">
        <CircleAlertIcon />
      </IconTile>
      <div className="flex max-w-md flex-col gap-1.5">
        <p className="text-heading font-display text-base font-semibold">{title}</p>
        {description ? (
          <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
        ) : null}
      </div>
      {retry || action ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {retry ? (
            <Button variant="outline" onClick={onRetry}>
              <RefreshCwIcon aria-hidden="true" />
              {retryLabel}
            </Button>
          ) : null}
          {action}
        </div>
      ) : null}
      {reference ? (
        <p className="text-muted-foreground bg-muted rounded-sm px-2 py-1 font-mono text-xs">
          {reference}
        </p>
      ) : null}
    </div>
  );
}

export interface LoadingStateProps extends ComponentProps<'div'> {
  /** Announced to screen readers while the skeleton is shown, e.g. "Loading tenders…". */
  label: string;
  /** How many placeholder rows to draw. */
  rows?: number;
}

/**
 * A list-shaped placeholder: rows with a mark, two lines and a status column,
 * so the content that replaces it does not move the page.
 */
export function LoadingState({ label, rows = 3, className, ...props }: LoadingStateProps) {
  return (
    <div
      data-slot="loading-state"
      role="status"
      aria-busy="true"
      className={cn('flex flex-col gap-3', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="bg-card flex items-start gap-4 rounded-lg border p-4">
          <Skeleton className="size-10 shrink-0" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <Skeleton className="hidden h-5 w-16 sm:block" />
        </div>
      ))}
    </div>
  );
}
