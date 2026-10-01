'use client';

import { Button, Checkbox, Label, Popover, PopoverContent, PopoverTrigger, cn } from '@pintell/ui';
import { ChevronDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import type { FilterOption } from '@/components/data/list-filters';

/**
 * A filter holding several values of one enum: a button summarising the selection over a
 * checkbox list. The selection is handed back in option order so the URL stays canonical.
 */
export function MultiSelectFilter<V extends string>({
  label,
  options,
  selected,
  onChange,
  className,
}: {
  label: string;
  options: readonly FilterOption<V>[];
  selected: readonly V[];
  onChange: (values: V[]) => void;
  className?: string;
}) {
  const t = useTranslations('consoleReview.shared');
  const tList = useTranslations('consoleLayout.list');
  const id = useId();
  const chosen = new Set<string>(selected);
  const first = options.find((option) => chosen.has(option.value));
  const summary =
    selected.length === 0
      ? tList('all')
      : selected.length === 1 && first !== undefined
        ? first.label
        : t('selected', { count: selected.length });

  const toggle = (value: V, checked: boolean) => {
    const next = new Set(chosen);
    if (checked) {
      next.add(value);
    } else {
      next.delete(value);
    }
    onChange(options.map((option) => option.value).filter((item) => next.has(item)));
  };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id={id}
            variant="outline"
            size="sm"
            className="max-w-64 min-w-40 justify-between font-normal"
          >
            <span className="truncate">{summary}</span>
            <ChevronDownIcon aria-hidden="true" className="opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-1.5">
          <fieldset>
            <legend className="sr-only">{label}</legend>
            <ul className="flex max-h-72 flex-col overflow-y-auto">
              {options.map((option, index) => {
                const optionId = `${id}-${String(index)}`;
                return (
                  <li
                    key={option.value}
                    className="hover:bg-accent flex items-start gap-2 rounded-sm px-2 py-1.5"
                  >
                    <Checkbox
                      id={optionId}
                      checked={chosen.has(option.value)}
                      onCheckedChange={(state) => {
                        toggle(option.value, state === true);
                      }}
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor={optionId}
                      className="flex-1 cursor-pointer text-sm leading-snug font-normal"
                    >
                      {option.label}
                    </Label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {selected.length === 0 ? null : (
            <Button
              variant="ghost"
              size="sm"
              className="mt-1 w-full"
              onClick={() => {
                onChange([]);
              }}
            >
              {t('clearSelection')}
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
