'use client';

import { Checkbox, cn, Input } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

/** One checkable entry: a vocabulary code or an evidence document. */
export interface Choice {
  value: string;
  label: string;
  /** A second, quieter line (a document's type and date). */
  detail?: string;
}

/** Choices under an optional heading (the subsectors of one sector). */
export interface ChoiceGroup {
  label: string | null;
  choices: readonly Choice[];
}

/** A list long enough to need a filter box. */
const FILTER_FROM = 10;

export interface ChoiceListProps {
  id: string;
  /** The element naming the list (the field's label). */
  labelledBy: string;
  describedBy?: string | undefined;
  groups: readonly ChoiceGroup[];
  /** The chosen values, in the order they were chosen. */
  selected: readonly string[];
  onChange: (next: string[]) => void;
  /** How a chosen value outside every group reads (a code stored before the vocabulary). */
  unknownLabel: (value: string) => string;
  disabled: boolean;
  invalid: boolean;
}

/**
 * Several choices from a closed list, as checkboxes: every option stays in
 * view (no hidden menu to discover), long lists get a filter, and a chosen
 * value the list no longer offers is shown first so it can be unchecked.
 */
export function ChoiceList({
  id,
  labelledBy,
  describedBy,
  groups,
  selected,
  onChange,
  unknownLabel,
  disabled,
  invalid,
}: ChoiceListProps) {
  const t = useTranslations('webProfile.field');
  const [filter, setFilter] = useState('');
  const known = useMemo(
    () => new Set(groups.flatMap((group) => group.choices.map((choice) => choice.value))),
    [groups],
  );
  const unknown = selected.filter((value) => !known.has(value));
  const all: ChoiceGroup[] = [
    ...(unknown.length === 0
      ? []
      : [
          { label: null, choices: unknown.map((value) => ({ value, label: unknownLabel(value) })) },
        ]),
    ...groups,
  ];
  const total = all.reduce((sum, group) => sum + group.choices.length, 0);
  const needle = filter.trim().toLocaleLowerCase();
  const visible = all
    .map((group) => ({
      ...group,
      choices:
        needle === ''
          ? group.choices
          : group.choices.filter((choice) => choice.label.toLocaleLowerCase().includes(needle)),
    }))
    .filter((group) => group.choices.length > 0);
  const chosen = new Set(selected);

  const toggle = (value: string, on: boolean): void => {
    onChange(on ? [...selected, value] : selected.filter((entry) => entry !== value));
  };

  return (
    <div
      id={id}
      role="group"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      className={cn(
        'flex flex-col gap-1.5 rounded-md border p-2',
        invalid && 'border-destructive',
        disabled && 'opacity-60',
      )}
    >
      <p className="text-muted-foreground text-xs" aria-live="polite">
        {t('chosen', { count: selected.length })}
      </p>
      {total >= FILTER_FROM ? (
        <Input
          type="search"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
          }}
          placeholder={t('filter')}
          aria-label={t('filter')}
          className="h-8 text-xs"
          disabled={disabled}
        />
      ) : null}
      <div className="flex max-h-56 flex-col gap-2 overflow-y-auto">
        {visible.map((group, index) => (
          <div key={group.label ?? `group-${String(index)}`} className="flex flex-col gap-1">
            {group.label === null ? null : (
              <p className="text-muted-foreground pt-1 text-[0.6875rem] font-semibold tracking-[0.04em] uppercase">
                {group.label}
              </p>
            )}
            {group.choices.map((choice) => (
              <label
                key={choice.value}
                className="hover:bg-muted/50 flex cursor-pointer items-start gap-2 rounded-sm px-1 py-0.5 text-sm"
              >
                <Checkbox
                  className="mt-0.5"
                  checked={chosen.has(choice.value)}
                  disabled={disabled}
                  onCheckedChange={(state) => {
                    toggle(choice.value, state === true);
                  }}
                />
                <span className="flex min-w-0 flex-col">
                  <span>{choice.label}</span>
                  {choice.detail === undefined ? null : (
                    <span className="text-muted-foreground text-xs">{choice.detail}</span>
                  )}
                </span>
              </label>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
