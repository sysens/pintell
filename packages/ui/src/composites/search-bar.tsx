'use client';

import { SearchIcon } from 'lucide-react';
import { useState, type ComponentProps, type SubmitEvent } from 'react';

import { cn } from '../lib/cn.js';
import { Button } from '../ui/button.js';
import { Input } from '../ui/input.js';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.js';

export interface SearchScope {
  value: string;
  label: string;
}

type SearchScopeProps =
  | { scopes?: undefined; scopeLabel?: undefined; scopeName?: undefined; defaultScope?: undefined }
  | {
      /** "Search in" choices (tenders, awards, companies). */
      scopes: readonly SearchScope[];
      /** Accessible name of the scope select. */
      scopeLabel: string;
      /** Query parameter carrying the scope. Defaults to `in`. */
      scopeName?: string;
      defaultScope?: string;
    };

export type SearchBarProps = Omit<ComponentProps<'form'>, 'action' | 'onSubmit' | 'children'> &
  SearchScopeProps & {
    /** Accessible name of the query field. */
    label: string;
    submitLabel: string;
    placeholder?: string;
    /** Query parameter carrying the text. Defaults to `q`. */
    name?: string;
    defaultValue?: string;
    /** Where the GET form submits when `onSearch` is not given; works without JavaScript. */
    action?: string;
    /** Handles the search in the client instead of submitting the form. */
    onSearch?: (query: string, scope: string | undefined) => void;
    /**
     * `raised` (default): a white card field. `glass`: a translucent pill with a
     * pill button, for the black landing hero.
     */
    appearance?: 'raised' | 'glass';
  };

/**
 * The large search field of list pages and the landing hero, after a classic
 * tender-portal search page: a query input with a search icon, an
 * optional "search in" select and the submit button. From `sm` the three sit in
 * one raised field that carries the focus ring; below it they stack.
 */
export function SearchBar({
  label,
  submitLabel,
  placeholder,
  name = 'q',
  defaultValue,
  action,
  onSearch,
  scopes,
  scopeLabel,
  scopeName = 'in',
  defaultScope,
  appearance = 'raised',
  className,
  ...props
}: SearchBarProps) {
  const [scope, setScope] = useState(defaultScope ?? scopes?.[0]?.value);
  const glass = appearance === 'glass';

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    if (!onSearch) {
      return;
    }
    event.preventDefault();
    const raw = new FormData(event.currentTarget).get(name);
    onSearch(typeof raw === 'string' ? raw.trim() : '', scope);
  }

  return (
    <form
      data-slot="search-bar"
      role="search"
      method="get"
      action={action}
      onSubmit={handleSubmit}
      className={cn(
        'sm:border-border-strong sm:bg-card sm:shadow-card sm:focus-within:border-primary sm:focus-within:ring-primary/20 flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:gap-1 sm:rounded-xl sm:border sm:p-1.5 sm:transition-[border-color,box-shadow] sm:duration-150 sm:focus-within:ring-3',
        glass &&
          'sm:border-foreground/25 sm:focus-within:border-foreground/60 sm:focus-within:ring-foreground/10 sm:rounded-full sm:bg-white/5 sm:pl-3 sm:shadow-none sm:backdrop-blur-sm',
        className,
      )}
      {...props}
    >
      <div className="relative min-w-0 flex-1">
        <SearchIcon
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 z-20 size-5 -translate-y-1/2 sm:left-3"
        />
        <Input
          type="search"
          name={name}
          aria-label={label}
          placeholder={placeholder}
          defaultValue={defaultValue}
          autoComplete="off"
          enterKeyHint="search"
          className={cn(
            'relative h-12 pl-11 text-base sm:h-11 sm:border-0 sm:pl-10 sm:shadow-none sm:focus-visible:ring-0',
            glass && 'rounded-full sm:bg-transparent',
          )}
        />
      </div>
      {scopes && scopes.length > 0 ? (
        <Select name={scopeName} value={scope} onValueChange={setScope}>
          <SelectTrigger
            size="lg"
            aria-label={scopeLabel}
            className="sm:bg-subtle sm:focus-visible:bg-accent relative h-12 w-full sm:h-11 sm:w-44 sm:shrink-0 sm:rounded-md sm:border-0 sm:shadow-none sm:focus-visible:ring-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {scopes.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {glass ? (
        <Button
          type="submit"
          size="lg"
          shape="pill"
          variant="inverse"
          className="h-12 px-7 sm:h-11"
        >
          {submitLabel}
        </Button>
      ) : (
        <Button type="submit" size="lg" className="h-12 px-6 sm:h-11 sm:rounded-lg">
          <SearchIcon aria-hidden="true" className="size-4.5" />
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
