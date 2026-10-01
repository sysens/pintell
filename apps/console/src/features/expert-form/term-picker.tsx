'use client';

import type { NamedRef, TermKind } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { useErrorText } from '@/components/feedback/use-feedback';

import {
  optionKey,
  TERM_NAME_MAX,
  useCreateTerm,
  useTermSearch,
  type TermOption,
} from './use-term-search';

interface TermPickerBaseProps {
  kind: TermKind;
  /** Id of the visible label (the picker has no label of its own). */
  labelledBy: string;
  /** Id for the text input, so a `<label htmlFor>` focuses it. */
  id?: string;
  describedBy?: string;
  invalid?: boolean;
  placeholder?: string;
  /** A form may add what is missing; set false to only choose existing values. */
  allowCreate?: boolean;
}

export type TermPickerProps = TermPickerBaseProps &
  (
    | { multiple: true; value: readonly NamedRef[]; onChange: (value: NamedRef[]) => void }
    | { multiple?: false; value: NamedRef | null; onChange: (value: NamedRef | null) => void }
  );

const refOf = (term: NamedRef): NamedRef => ({ id: term.id, name: term.name });

/**
 * Choose values from one expert vocabulary, or add a missing one in place (port of the
 * legacy TermPicker). Arrow keys open the menu and cycle through it, Enter picks and never
 * submits the form, Escape closes only the menu, Backspace in an empty input removes the
 * last chip.
 */
export function TermPicker(props: TermPickerProps) {
  const { kind, labelledBy, id, describedBy, invalid = false, allowCreate = true } = props;
  const t = useTranslations('consoleExpertForm.termPicker');
  const errorText = useErrorText();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const selected: readonly NamedRef[] =
    props.multiple === true ? props.value : props.value === null ? [] : [props.value];
  const { options, typed, searching, error } = useTermSearch({
    kind,
    text,
    open,
    selected,
    allowCreate,
  });
  const create = useCreateTerm(kind);
  const found = options.findIndex((option) => optionKey(option) === activeKey);
  const activeIndex = options.length === 0 ? -1 : Math.max(found, 0);
  const showInput = props.multiple === true || props.value === null;
  const menuOpen = open && showInput;
  const failure = create.error ?? error;
  const optionId = (index: number) => `${listId}-option-${String(index)}`;

  function choose(term: NamedRef) {
    setText('');
    create.reset();
    if (props.multiple === true) {
      if (!props.value.some((item) => item.id === term.id)) {
        props.onChange([...props.value, refOf(term)]);
      }
      return;
    }
    props.onChange(refOf(term));
    setOpen(false);
  }

  function pick(option: TermOption) {
    if (option.type === 'term') {
      choose(option.term);
      return;
    }
    if (create.isPending) {
      return;
    }
    create.mutate(option.name, {
      onSuccess: ({ term }) => {
        choose(term);
      },
    });
  }

  function remove(term: NamedRef) {
    if (props.multiple === true) {
      props.onChange(props.value.filter((item) => item.id !== term.id));
      return;
    }
    props.onChange(null);
    // The input only exists again once the value is cleared.
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = options[(activeIndex + step + options.length) % options.length];
      if (next !== undefined) {
        setActiveKey(optionKey(next));
      }
      return;
    }
    if (event.key === 'Enter') {
      // Never let Enter in a picker submit the surrounding form.
      event.preventDefault();
      const option = open ? options[activeIndex] : undefined;
      if (option !== undefined) {
        pick(option);
      }
      return;
    }
    if (event.key === 'Escape' && open) {
      // Close the menu, not a dialog around the picker.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }
    if (event.key === 'Backspace' && text === '' && props.multiple === true) {
      const last = props.value.at(-1);
      if (last !== undefined) {
        remove(last);
      }
    }
  }

  return (
    <div className="relative">
      <div
        className={cn(
          'border-input bg-background flex min-h-9 w-full flex-wrap items-center gap-1 rounded-md border px-2 py-1 text-sm',
          'focus-within:border-ring focus-within:ring-ring/40 focus-within:ring-2',
          invalid && 'border-destructive ring-destructive/25 ring-2',
        )}
        onMouseDown={(event) => {
          // A click on the empty part of the control focuses the input, like a text field.
          if (event.target === event.currentTarget) {
            event.preventDefault();
            inputRef.current?.focus();
          }
        }}
      >
        {selected.map((term) => (
          <span
            key={term.id}
            className="bg-secondary text-secondary-foreground inline-flex max-w-full items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-semibold"
          >
            <span className="truncate">{term.name}</span>
            <button
              type="button"
              className="hover:text-destructive focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2"
              aria-label={t('remove', { name: term.name })}
              onClick={() => {
                remove(term);
              }}
            >
              <XIcon className="size-3" aria-hidden="true" />
            </button>
          </span>
        ))}
        {showInput ? (
          <input
            ref={inputRef}
            id={id}
            value={text}
            maxLength={TERM_NAME_MAX}
            autoComplete="off"
            placeholder={selected.length > 0 ? undefined : (props.placeholder ?? t('placeholder'))}
            role="combobox"
            aria-expanded={menuOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-labelledby={labelledBy}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            aria-activedescendant={menuOpen && activeIndex >= 0 ? optionId(activeIndex) : undefined}
            className="placeholder:text-muted-foreground h-7 min-w-24 flex-1 bg-transparent outline-none"
            onChange={(event) => {
              setText(event.target.value);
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
        ) : null}
      </div>
      {menuOpen ? (
        // mousedown is cancelled so choosing an option does not blur the input first.
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelledBy}
          className="bg-popover text-popover-foreground absolute top-full right-0 left-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-md border py-1 text-sm shadow-md"
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {options.map((option, index) => (
            <li
              key={optionKey(option)}
              id={optionId(index)}
              role="option"
              aria-selected={index === activeIndex}
              className={cn(
                'flex cursor-pointer items-center justify-between gap-3 px-2 py-1.5',
                index === activeIndex && 'bg-accent text-accent-foreground',
                option.type === 'create' && 'text-foreground font-semibold underline-offset-4',
              )}
              onMouseMove={() => {
                setActiveKey(optionKey(option));
              }}
              onClick={() => {
                pick(option);
              }}
            >
              {option.type === 'term' ? (
                <>
                  <span className="min-w-0 truncate">{option.term.name}</span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {t('usage', { count: option.term.usage })}
                  </span>
                </>
              ) : create.isPending ? (
                t('adding', { name: option.name })
              ) : (
                t('add', { name: option.name })
              )}
            </li>
          ))}
          {options.length === 0 ? (
            <li role="presentation" className="text-muted-foreground px-2 py-1.5">
              {searching ? t('searching') : typed === '' ? t('typeToSearch') : t('noMatch')}
            </li>
          ) : null}
          {failure === null ? null : (
            <li role="presentation" className="text-destructive px-2 py-1.5 text-xs">
              {errorText(failure).message}
            </li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
