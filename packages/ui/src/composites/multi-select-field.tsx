'use client';

import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { cn } from '../lib/cn.js';
import { Button } from '../ui/button.js';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '../ui/command.js';
import { Label } from '../ui/label.js';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.js';
import { Switch } from '../ui/switch.js';

export interface MultiSelectOption {
  value: string;
  label: string;
  /** Number of results with this value under the current filters. */
  count?: number;
  /** Decorative mark before the label (a country's flag); the label carries the meaning. */
  icon?: ReactNode;
}

export interface MultiSelectGroup {
  /** Heading above the group's options; a flat list is one group without one. */
  heading?: string;
  options: readonly MultiSelectOption[];
}

export type MultiSelectMatchMode = 'any' | 'all';

/** An ANY/ALL switch: whether a result needs one of the selected values or every one. */
export interface MultiSelectMatch {
  value: MultiSelectMatchMode;
  onValueChange: (value: MultiSelectMatchMode) => void;
  labels: { any: string; all: string; anyHint: string; allHint: string };
}

export interface MultiSelectFieldLabels {
  /** Placeholder of the search box. */
  search: string;
  /** Shown when no option matches the search. */
  empty: string;
  /** Empties the selection. */
  clear: string;
}

export interface MultiSelectFieldProps {
  label: string;
  /** Trigger text while nothing is selected ("Any"). */
  placeholder: string;
  /** Decorative icon at the start of the trigger. */
  icon?: ReactNode;
  groups: readonly MultiSelectGroup[];
  selected: readonly string[];
  /** Receives the whole new selection: options in list order, then values no option lists. */
  onSelectedChange: (selected: string[]) => void;
  labels: MultiSelectFieldLabels;
  match?: MultiSelectMatch;
  /** Locale-aware count formatting; defaults to plain digits. */
  formatCount?: (count: number) => string;
  /**
   * Searching on the server: each keystroke is reported here and the options
   * are shown as given rather than filtered in place.
   */
  onSearchChange?: (search: string) => void;
  onOpenChange?: (open: boolean) => void;
  /** A line above the options while they load or after they failed. */
  status?: string;
  className?: string;
}

/** Case-insensitive substring match on the option's label (cmdk passes it as a keyword). */
function matchesLabel(_value: string, search: string, keywords?: string[]): number {
  const needle = search.trim().toLocaleLowerCase();
  return (keywords ?? []).some((keyword) => keyword.toLocaleLowerCase().includes(needle)) ? 1 : 0;
}

function MatchSwitch({ id, match }: { id: string; match: MultiSelectMatch }) {
  const all = match.value === 'all';
  const mode = (active: boolean) =>
    cn('transition-colors duration-150', active ? 'text-foreground' : 'text-muted-foreground');
  return (
    <div className="border-b px-3 py-2.5">
      <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.04em] uppercase">
        <span aria-hidden="true" className={mode(!all)}>
          {match.labels.any}
        </span>
        <Switch
          checked={all}
          onCheckedChange={(checked) => {
            match.onValueChange(checked ? 'all' : 'any');
          }}
          aria-label={match.labels.all}
          aria-describedby={`${id}-hint`}
        />
        <span aria-hidden="true" className={mode(all)}>
          {match.labels.all}
        </span>
      </div>
      <p id={`${id}-hint`} className="text-muted-foreground mt-1.5 text-xs leading-snug">
        <span className="text-foreground font-semibold uppercase">
          {all ? match.labels.all : match.labels.any}
        </span>
        {' — '}
        {all ? match.labels.allHint : match.labels.anyHint}
      </p>
    </div>
  );
}

/**
 * A filter field that reads like an input: label, then a bordered trigger
 * with an icon and the selection. It opens a searchable, grouped checklist
 * with counts (arrow keys move, Enter toggles, Escape closes), optionally
 * with an ANY/ALL switch for how the choices combine.
 */
export function MultiSelectField({
  label,
  placeholder,
  icon,
  groups,
  selected,
  onSelectedChange,
  labels,
  match,
  formatCount = String,
  onSearchChange,
  onOpenChange,
  status,
  className,
}: MultiSelectFieldProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const options = groups.flatMap((group) => group.options);
  const byValue = new Map(options.map((option) => [option.value, option]));
  const chosen = new Set(selected);
  const summary = selected.map((value) => byValue.get(value)?.label ?? value).join(', ');

  function toggle(value: string) {
    const next = new Set(chosen);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    const listed = options.map((option) => option.value).filter((item) => next.has(item));
    onSelectedChange([...listed, ...[...next].filter((item) => !byValue.has(item))]);
  }

  function changeOpen(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
    if (!next && search !== '') {
      setSearch('');
      onSearchChange?.('');
    }
  }

  return (
    <div data-slot="multi-select-field" className={cn('flex min-w-0 flex-col gap-2', className)}>
      <Label id={`${id}-label`} htmlFor={`${id}-trigger`}>
        {label}
      </Label>
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button
            id={`${id}-trigger`}
            type="button"
            aria-labelledby={`${id}-label ${id}-value`}
            className="border-input bg-background text-foreground hover:border-control focus-visible:border-primary focus-visible:ring-primary/20 data-[state=open]:border-primary flex h-10 w-full min-w-0 items-center gap-2.5 rounded-md border px-3 text-left text-sm shadow-xs transition-[color,border-color,box-shadow] duration-150 outline-none focus-visible:ring-3 max-sm:h-11 [&_svg]:shrink-0"
          >
            {icon === undefined ? null : (
              <span aria-hidden="true" className="text-muted-foreground flex [&_svg]:size-4">
                {icon}
              </span>
            )}
            <span
              id={`${id}-value`}
              className={cn('min-w-0 flex-1 truncate', summary === '' && 'text-muted-foreground')}
            >
              {summary === '' ? placeholder : summary}
            </span>
            {selected.length > 1 ? (
              <span className="bg-primary text-primary-foreground inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums">
                {formatCount(selected.length)}
              </span>
            ) : null}
            <ChevronDownIcon
              aria-hidden="true"
              className={cn(
                'text-muted-foreground size-4 transition-transform duration-200',
                open && 'rotate-180',
              )}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] min-w-64 overflow-hidden p-0"
        >
          <Command
            label={label}
            loop
            filter={matchesLabel}
            shouldFilter={onSearchChange === undefined}
          >
            <CommandInput
              value={search}
              onValueChange={(next) => {
                setSearch(next);
                onSearchChange?.(next);
              }}
              placeholder={labels.search}
            />
            {match === undefined ? null : <MatchSwitch id={id} match={match} />}
            {status === undefined ? null : (
              <p role="status" className="text-muted-foreground border-b px-3 py-2 text-xs">
                {status}
              </p>
            )}
            <CommandList aria-multiselectable="true">
              {status === undefined ? <CommandEmpty>{labels.empty}</CommandEmpty> : null}
              {groups.map((group, index) => (
                <CommandGroup key={group.heading ?? index} heading={group.heading}>
                  {group.options.map((option) => {
                    const checked = chosen.has(option.value);
                    return (
                      <CommandItem
                        key={option.value}
                        value={option.value}
                        keywords={[option.label]}
                        aria-checked={checked}
                        onSelect={() => {
                          toggle(option.value);
                        }}
                        className="items-start gap-2.5"
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            'border-control bg-background mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[0.3rem] border transition-colors duration-150',
                            checked && 'border-primary bg-primary text-primary-foreground',
                          )}
                        >
                          {checked ? (
                            <CheckIcon className="size-3.5 text-current" strokeWidth={3} />
                          ) : null}
                        </span>
                        {option.icon}
                        <span className="min-w-0 flex-1 leading-snug break-words">
                          {option.label}
                        </span>
                        {option.count === undefined ? null : (
                          <span className="text-muted-foreground shrink-0 pt-px text-xs tabular-nums">
                            {formatCount(option.count)}
                          </span>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </CommandList>
            {selected.length === 0 ? null : (
              <div className="border-t p-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => {
                    onSelectedChange([]);
                  }}
                >
                  {labels.clear}
                </Button>
              </div>
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
