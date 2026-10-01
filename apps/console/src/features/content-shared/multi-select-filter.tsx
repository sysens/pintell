'use client';

import { Button, Checkbox, Label, Popover, PopoverContent, PopoverTrigger } from '@pintell/ui';
import { ChevronDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import type { FilterOption } from '@/components/data/list-filters';

/**
 * Several values of one filter, chosen from a popover of checkboxes. The trigger states
 * the choice ("All", the one value, or "3 selected"), so the filter bar reads without
 * opening anything.
 */
export function MultiSelectFilter<V extends string>({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: readonly FilterOption<V>[];
  selected: readonly V[];
  /** Receives the whole new selection, in option order. */
  onChange: (values: V[]) => void;
}) {
  const t = useTranslations('consolePipeline.shared');
  const tList = useTranslations('consoleLayout.list');
  const id = useId();
  const labelId = `${id}-label`;
  const summaryId = `${id}-summary`;
  const chosen = new Set<V>(selected);
  const only =
    selected.length === 1 ? options.find((option) => option.value === selected[0]) : null;
  const summary =
    selected.length === 0
      ? tList('all')
      : (only?.label ?? t('selected', { count: selected.length }));

  const toggle = (value: V, checked: boolean) => {
    onChange(
      options
        .map((option) => option.value)
        .filter((item) => (item === value ? checked : chosen.has(item))),
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-xs leading-none font-semibold">
        {label}
      </span>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-labelledby={`${labelId} ${summaryId}`}
            className="min-w-40 justify-between font-normal"
          >
            <span id={summaryId} className="truncate">
              {summary}
            </span>
            <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-2">
          <fieldset>
            <legend className="sr-only">{label}</legend>
            <ul className="flex max-h-72 flex-col overflow-y-auto">
              {options.map((option) => {
                const optionId = `${id}-${option.value}`;
                return (
                  <li
                    key={option.value}
                    className="hover:bg-accent flex items-center gap-2 rounded-sm px-1.5 py-1"
                  >
                    <Checkbox
                      id={optionId}
                      checked={chosen.has(option.value)}
                      onCheckedChange={(state) => {
                        toggle(option.value, state === true);
                      }}
                    />
                    <Label htmlFor={optionId} className="flex-1 cursor-pointer text-sm font-normal">
                      {option.label}
                    </Label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {selected.length > 0 ? (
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
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  );
}
