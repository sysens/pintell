import type { Locale } from '@pintell/i18n';
import { useId } from 'react';

import { formatNumber } from '@/lib/format/numbers';

/**
 * A short "value — count" list (awards by sector, by country, by role) with
 * bars proportional to the largest count. The figure is always printed; the
 * bar only repeats it.
 */
export function TallyList({
  title,
  rows,
  locale,
}: {
  title: string;
  rows: readonly { key: string; label: string; count: number }[];
  locale: Locale;
}) {
  const id = useId();
  if (rows.length === 0) {
    return null;
  }
  const max = Math.max(...rows.map((row) => row.count), 1);
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <h3
        id={id}
        className="text-muted-foreground text-xs font-semibold tracking-[0.04em] uppercase"
      >
        {title}
      </h3>
      <ul className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-col gap-1">
            <span className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{row.label}</span>
              <span className="text-heading shrink-0 font-semibold tabular-nums">
                {formatNumber(row.count, locale)}
              </span>
            </span>
            <span aria-hidden="true" className="bg-muted block h-1.5 overflow-hidden rounded-full">
              <span
                className="bg-primary block h-full rounded-full"
                style={{ width: `${String((row.count / max) * 100)}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
