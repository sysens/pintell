import { cn, StatTile } from '@pintell/ui';
import type { ReactNode } from 'react';

export interface MarketFigure {
  id: string;
  label: string;
  /** Already formatted for the locale. */
  value: string;
  description?: string;
  icon?: ReactNode;
}

/**
 * The headline figures of a market list, each read from the API (no figure is
 * shown that the data does not hold). Absent figures are left out, not zeroed.
 */
export function MarketStats({
  label,
  figures,
  className,
}: {
  label: string;
  figures: readonly MarketFigure[];
  className?: string;
}) {
  if (figures.length === 0) {
    return null;
  }
  return (
    <section
      aria-label={label}
      className={cn(
        'grid grid-cols-2 gap-3',
        figures.length >= 4 ? 'lg:grid-cols-4' : 'sm:grid-cols-3',
        className,
      )}
    >
      {figures.map((figure, index) => (
        <StatTile
          key={figure.id}
          label={figure.label}
          value={figure.value}
          description={figure.description}
          icon={figure.icon}
          className={cn(
            'p-3.5',
            figures.length === 3 && index === 2 ? 'col-span-2 sm:col-span-1' : undefined,
          )}
        />
      ))}
    </section>
  );
}
