'use client';

import { cn } from '@pintell/ui';
import { CheckIcon } from 'lucide-react';

import { CountryFlag } from './country-flag';
import { useTenderListNavigation } from './list-navigation';

export interface FocusCountry {
  /** The upstream name, which the `country` filter carries. */
  value: string;
  label: string;
  /** ISO 3166-1 alpha-2 code, or null when it is unknown. */
  iso2: string | null;
  count: number;
  countText: string;
  hint: string;
}

/**
 * The focus countries as a strip of toggles above the feed (legacy
 * `FilterPanel` flag strip). A country with nothing under the current filters
 * is disabled — the click could only land on an empty list — unless it is the
 * one selected, so the strip stays its own "off" switch.
 */
export function FocusFlags({ label, countries }: { label: string; countries: FocusCountry[] }) {
  const { query, apply } = useTenderListNavigation();
  return (
    <ul
      aria-label={label}
      className="-mx-4 flex [scrollbar-width:thin] gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
    >
      {countries.map((country) => {
        const active = query.country.includes(country.value);
        return (
          <li key={country.value} className="shrink-0">
            <button
              type="button"
              aria-pressed={active}
              disabled={country.count === 0 && !active}
              title={country.hint}
              onClick={() => {
                apply({
                  country: active
                    ? query.country.filter((value) => value !== country.value)
                    : [...query.country, country.value],
                });
              }}
              className={cn(
                'label-mono focus-visible:ring-ring inline-flex h-11 items-center gap-2 rounded-full border px-3.5 transition-colors duration-150 outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9',
                active
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'text-foreground border-border-strong hover:border-foreground/60',
              )}
            >
              {active ? (
                <CheckIcon aria-hidden="true" className="size-3.5" />
              ) : (
                <CountryFlag code={country.iso2} />
              )}
              <span>{country.label}</span>
              <span
                className={cn(
                  'tabular-nums',
                  active ? 'text-primary-foreground/70' : 'text-signal-foreground',
                )}
              >
                {country.countText}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
