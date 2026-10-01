'use client';

import { ChevronDownIcon } from 'lucide-react';
import { Collapsible } from 'radix-ui';
import { type ReactNode, useId, useState } from 'react';

import { cn } from '../lib/cn.js';
import { Checkbox } from '../ui/checkbox.js';

export interface FacetOption {
  value: string;
  label: string;
  /** Number of results with this value under the current filters. */
  count?: number;
  /** Decorative mark before the label (a country's flag, say); the label carries the meaning. */
  icon?: ReactNode;
}

export interface FacetFilterLabels {
  showMore: string;
  showLess: string;
}

export interface FacetFilterProps {
  title: string;
  options: readonly FacetOption[];
  /** Currently selected option values. */
  selected: readonly string[];
  /** Receives the full new selection, in option order. */
  onSelectedChange: (selected: string[]) => void;
  labels: FacetFilterLabels;
  /** Options shown before "show more". Selected options are always shown. */
  limit?: number;
  defaultOpen?: boolean;
  /** Locale-aware count formatting; defaults to plain digits. */
  formatCount?: (count: number) => string;
  className?: string;
}

/**
 * One group of a filter sidebar: a collapsible heading over checkboxes with
 * result counts, truncated to `limit` options behind a "show more" toggle.
 */
export function FacetFilter({
  title,
  options,
  selected,
  onSelectedChange,
  labels,
  limit = 5,
  defaultOpen = true,
  formatCount = String,
  className,
}: FacetFilterProps) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const chosen = new Set(selected);
  const truncated = options.length > limit;
  const visible = options
    .map((option, index) => ({ option, index }))
    .filter(({ option, index }) => expanded || index < limit || chosen.has(option.value));

  function toggle(value: string, checked: boolean) {
    const next = new Set(chosen);
    if (checked) {
      next.add(value);
    } else {
      next.delete(value);
    }
    onSelectedChange(options.map((option) => option.value).filter((item) => next.has(item)));
  }

  const listId = `${id}-options`;
  return (
    <Collapsible.Root
      data-slot="facet-filter"
      defaultOpen={defaultOpen}
      className={cn('border-b py-3 last:border-b-0', className)}
    >
      <Collapsible.Trigger className="group text-heading focus-visible:ring-ring hover:bg-accent/60 -mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[0.8125rem] font-semibold outline-none focus-visible:ring-2 max-sm:min-h-11">
        <span className="flex items-center gap-2">
          {title}
          {chosen.size > 0 ? (
            <span className="border-primary/10 bg-primary/10 text-primary dark:border-primary/25 dark:bg-primary/15 inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 text-[0.6875rem] font-semibold tabular-nums">
              {formatCount(chosen.size)}
            </span>
          ) : null}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 transition-transform group-data-[state=open]:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Content className="data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down overflow-hidden">
        <ul id={listId} aria-label={title} className="flex flex-col pt-1.5">
          {visible.map(({ option, index }) => {
            const optionId = `${id}-${String(index)}`;
            const checked = chosen.has(option.value);
            return (
              <li
                key={option.value}
                className="hover:bg-accent/60 has-[[data-state=checked]]:bg-accent/40 -mx-2 flex items-start gap-2.5 rounded-md px-2 py-1.5 transition-colors duration-150 max-sm:min-h-11 max-sm:items-center"
              >
                <Checkbox
                  id={optionId}
                  checked={checked}
                  onCheckedChange={(state) => {
                    toggle(option.value, state === true);
                  }}
                  className="mt-0.5 max-sm:mt-0"
                />
                <label
                  htmlFor={optionId}
                  className="text-foreground flex min-w-0 flex-1 cursor-pointer items-start justify-between gap-2 text-[0.8125rem] leading-snug"
                >
                  <span className="flex min-w-0 items-start gap-2">
                    {option.icon}
                    <span className="min-w-0 break-words">{option.label}</span>
                  </span>
                  {option.count === undefined ? null : (
                    <span className="text-muted-foreground shrink-0 pt-px text-xs tabular-nums">
                      {formatCount(option.count)}
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
        {truncated ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => {
              setExpanded((value) => !value);
            }}
            className="text-link focus-visible:ring-ring hover:bg-accent/60 -mx-2 mt-1 inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold outline-none focus-visible:ring-2 max-sm:min-h-11"
          >
            {expanded ? labels.showLess : labels.showMore}
          </button>
        ) : null}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
