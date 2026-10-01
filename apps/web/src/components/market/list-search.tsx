import { Button, Input } from '@pintell/ui';
import { SearchIcon } from 'lucide-react';

export interface ListSearchProps {
  /** Locale-prefixed address the GET form submits to. */
  action: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  value: string | undefined;
  /** The other filters in force, kept when a new search is submitted (the page is not). */
  keep?: Readonly<Record<string, string | undefined>>;
}

/**
 * The search box of a market list: a plain GET form, so the address holds the
 * state and every search can be linked. Filters chosen in the sidebar travel
 * as hidden fields; the page number does not, a new search starts at page one.
 */
export function ListSearch({
  action,
  label,
  placeholder,
  submitLabel,
  value,
  keep = {},
}: ListSearchProps) {
  return (
    <form method="get" action={action} role="search" className="flex w-full gap-2">
      <label htmlFor="list-search-q" className="sr-only">
        {label}
      </label>
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          id="list-search-q"
          name="q"
          type="search"
          defaultValue={value}
          placeholder={placeholder}
          maxLength={200}
          className="h-11 pl-9 text-[0.9375rem] sm:h-10"
        />
      </div>
      {Object.entries(keep).map(([name, kept]) =>
        kept === undefined ? null : <input key={name} type="hidden" name={name} value={kept} />,
      )}
      <Button type="submit" className="h-11 px-4 sm:h-10">
        <SearchIcon aria-hidden="true" className="sm:hidden" />
        <span className="sr-only sm:not-sr-only">{submitLabel}</span>
      </Button>
    </form>
  );
}
