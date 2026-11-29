import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export type StatTileTone = 'neutral' | 'positive' | 'negative';

const DELTA_TONES: Readonly<Record<StatTileTone, string>> = {
  neutral: 'text-muted-foreground',
  positive: 'text-success-foreground',
  negative: 'text-destructive-foreground',
};

export interface StatTileProps extends ComponentProps<'div'> {
  label: ReactNode;
  /** The figure, already formatted for the locale. */
  value: ReactNode;
  /** A line of context under the figure (period, comparison, freshness). */
  description?: ReactNode;
  icon?: ReactNode;
  /** A change next to the figure (`+12 this week`), coloured by `deltaTone` and never by colour alone. */
  delta?: ReactNode;
  deltaTone?: StatTileTone;
  /** `card`: a bordered tile. `plain`: no surface, for figures set inside a hero or panel. */
  variant?: 'card' | 'plain';
}

/** A single headline figure (open notices, awards this month, queue depth). */
export function StatTile({
  label,
  value,
  description,
  icon,
  delta,
  deltaTone = 'neutral',
  variant = 'card',
  className,
  ...props
}: StatTileProps) {
  return (
    <div
      data-slot="stat-tile"
      data-variant={variant}
      className={cn(
        'text-card-foreground flex min-w-0 items-start gap-3',
        variant === 'card' && 'bg-card rounded-lg border p-4 shadow-xs',
        className,
      )}
      {...props}
    >
      {icon ? (
        <div
          aria-hidden="true"
          data-slot="stat-tile-icon"
          className="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-md border [&>svg]:size-4.5"
        >
          {icon}
        </div>
      ) : null}
      <div className="flex min-w-0 flex-col gap-1">
        <p
          data-slot="stat-tile-label"
          className="text-muted-foreground text-xs font-semibold tracking-[0.02em]"
        >
          {label}
        </p>
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span
            data-slot="stat-tile-value"
            className="text-heading text-[1.625rem] leading-none font-bold tracking-[-0.02em] tabular-nums"
          >
            {value}
          </span>
          {delta ? (
            <span className={cn('text-xs font-semibold tabular-nums', DELTA_TONES[deltaTone])}>
              {delta}
            </span>
          ) : null}
        </p>
        {description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
      </div>
    </div>
  );
}
