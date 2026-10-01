'use client';

import {
  Button,
  cn,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@pintell/ui';
import { SearchIcon, XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';

/** Radix Select reserves the empty string, so "no filter" has its own value. */
const ALL = '__all';

/** Keystrokes settle for this long before the URL (and the query) changes. */
const SEARCH_DEBOUNCE_MS = 350;

export interface FilterOption<V extends string> {
  value: V;
  label: string;
}

/**
 * The toolbar of filters above a list, on its own white strip; `role="search"` makes it
 * a landmark. The clear button sits at the far end once any filter is set.
 */
export function FilterBar({
  children,
  active,
  onClear,
  className,
}: {
  children: ReactNode;
  /** Whether any filter is set; shows the clear button. */
  active: boolean;
  onClear: () => void;
  className?: string;
}) {
  const t = useTranslations('consoleLayout.list');
  return (
    <div
      role="search"
      aria-label={t('filters')}
      className={cn(
        'bg-card flex flex-wrap items-end gap-x-3 gap-y-3 rounded-lg border px-4 py-3',
        className,
      )}
    >
      {children}
      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          className="text-muted-foreground hover:text-foreground ms-auto"
        >
          <XIcon aria-hidden="true" />
          {t('clear')}
        </Button>
      ) : null}
    </div>
  );
}

export function SelectFilter<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V | undefined;
  options: readonly FilterOption<V>[];
  onChange: (value: V | undefined) => void;
}) {
  const t = useTranslations('consoleLayout.list');
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Select
        value={value ?? ALL}
        onValueChange={(next) => {
          onChange(options.find((option) => option.value === next)?.value);
        }}
      >
        <SelectTrigger id={id} size="sm" className="min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t('all')}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * Free-text filter. Typing updates the URL after a short pause (history `replace`, so Back
 * skips intermediate states); Enter applies at once.
 */
export function SearchFilter({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value ?? '');
  const [applied, setApplied] = useState(value);
  // The URL changed from outside (Clear filters, Back): show what it now says.
  if (value !== applied) {
    setApplied(value);
    setText(value ?? '');
  }

  useEffect(() => {
    const next = text.trim() === '' ? undefined : text.trim();
    if (next === value) {
      return undefined;
    }
    const timer = setTimeout(() => {
      onChange(next);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text, value, onChange]);

  return (
    <form
      className="flex w-full flex-col gap-1.5 sm:w-auto"
      onSubmit={(event) => {
        event.preventDefault();
        onChange(text.trim() === '' ? undefined : text.trim());
      }}
    >
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
        />
        <Input
          id={id}
          type="search"
          value={text}
          maxLength={200}
          placeholder={placeholder}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="h-8 w-full pl-8 sm:w-64"
        />
      </div>
    </form>
  );
}
