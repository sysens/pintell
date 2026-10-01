'use client';

import { cn, Input, Label } from '@pintell/ui';
import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState, type KeyboardEvent } from 'react';

export interface PickedValue {
  value: string;
  name: string;
}

export interface PickerOption extends PickedValue {
  count: number;
}

export type PickerStatus = 'loading' | 'failed' | 'ready';

export interface FacetPickerProps {
  label: string;
  /** Chosen values with their names; shown as chips whatever the option list holds. */
  selected: readonly PickedValue[];
  /** Values offered for the current text, already without the chosen ones. */
  options: readonly PickerOption[];
  status: PickerStatus;
  formatCount: (count: number) => string;
  onSearch: (text: string) => void;
  onOpenChange: (open: boolean) => void;
  onPick: (option: PickerOption) => void;
  onRemove: (value: string) => void;
}

const chipRemoveClasses =
  'text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring inline-flex size-5 items-center justify-center rounded-sm outline-none focus-visible:ring-2';

/**
 * Type-ahead picker over one facet (ARIA combobox with a listbox). Arrow keys move
 * through the options, Enter picks, Escape closes, Backspace in the empty box removes the
 * last chip. Each chip has its own remove button.
 */
export function FacetPicker({
  label,
  selected,
  options,
  status,
  formatCount,
  onSearch,
  onOpenChange,
  onPick,
  onRemove,
}: FacetPickerProps) {
  const t = useTranslations('consoleExperts.picker');
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const [text, setText] = useState('');
  const [open, setOpenState] = useState(false);
  const [active, setActive] = useState(0);
  const activeIndex = options.length === 0 ? -1 : Math.min(active, options.length - 1);
  const optionId = (index: number) => `${id}-option-${String(index)}`;

  function setOpen(next: boolean) {
    if (next !== open) {
      setOpenState(next);
      onOpenChange(next);
    }
  }

  function changeText(next: string) {
    setText(next);
    setActive(0);
    onSearch(next);
  }

  function pick(option: PickerOption) {
    onPick(option);
    changeText('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (options.length > 0) {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActive((activeIndex + step + options.length) % options.length);
      }
    } else if (event.key === 'Enter') {
      const option = open && activeIndex >= 0 ? options[activeIndex] : undefined;
      if (option !== undefined) {
        event.preventDefault();
        pick(option);
      }
    } else if (event.key === 'Escape' && open) {
      // Close the list only, not a dialog or sheet around the picker.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Backspace' && text === '') {
      const last = selected.at(-1);
      if (last !== undefined) {
        onRemove(last.value);
      }
    }
  }

  const note =
    status === 'failed'
      ? t('failed')
      : status === 'loading'
        ? t('loading')
        : text.trim() === ''
          ? t('empty')
          : t('noMatch', { text: text.trim() });

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={inputId} className="text-xs">
        {label}
      </Label>
      {selected.length === 0 ? null : (
        <ul aria-label={t('selected', { label })} className="flex flex-wrap gap-1">
          {selected.map((item) => (
            <li
              key={item.value}
              className="bg-muted inline-flex min-h-6 max-w-full items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-xs"
            >
              <span className="min-w-0 font-semibold break-words">{item.name}</span>
              <button
                type="button"
                aria-label={t('remove', { name: item.name })}
                className={chipRemoveClasses}
                onClick={() => {
                  onRemove(item.value);
                }}
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          value={text}
          maxLength={200}
          placeholder={t('placeholder')}
          className="h-8"
          onChange={(event) => {
            changeText(event.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
          }}
          onBlur={() => {
            setOpen(false);
          }}
          onKeyDown={onKeyDown}
        />
        {open ? (
          // Pressing inside the list must not blur the input before the click lands.
          <div
            className="bg-popover text-popover-foreground absolute z-20 mt-1 w-full rounded-md border p-1 shadow-md"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            <ul id={listId} role="listbox" aria-label={label} className="max-h-64 overflow-y-auto">
              {options.map((option, index) => (
                <li
                  key={option.value}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={cn(
                    'flex cursor-pointer items-start justify-between gap-2 rounded-sm px-2 py-1.5 text-sm',
                    index === activeIndex && 'bg-accent text-accent-foreground',
                  )}
                  onMouseEnter={() => {
                    setActive(index);
                  }}
                  onClick={() => {
                    pick(option);
                  }}
                >
                  <span className="min-w-0 break-words">{option.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {formatCount(option.count)}
                  </span>
                </li>
              ))}
            </ul>
            {options.length === 0 ? (
              <p role="status" className="text-muted-foreground px-2 py-1.5 text-xs">
                {note}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
