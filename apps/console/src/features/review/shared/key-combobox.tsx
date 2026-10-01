'use client';

import type { RequirementKeyDefinition } from '@pintell/contracts';
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
  cn,
} from '@pintell/ui';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useKeyLabel } from './use-requirement-keys';

/** The value cmdk reports for the "any key" entry; no stored key can contain spaces. */
const ANY = 'any key';

/**
 * A searchable list of vocabulary keys (label and key are both searched). Rendered inline
 * (the merge dialog) or inside the combobox popover (filters).
 */
export function KeyOptionList({
  keys,
  value,
  onSelect,
  allowAny = false,
  className,
}: {
  keys: readonly RequirementKeyDefinition[];
  value: string | undefined;
  onSelect: (key: string | undefined) => void;
  /** Offer an entry that clears the value (filters). */
  allowAny?: boolean;
  className?: string;
}) {
  const t = useTranslations('consoleReview.shared.keyPicker');
  const keyLabel = useKeyLabel();
  return (
    <Command className={className}>
      <CommandInput placeholder={t('search')} aria-label={t('search')} />
      <CommandList className="max-h-64">
        <CommandEmpty>{t('empty')}</CommandEmpty>
        <CommandGroup>
          {allowAny ? (
            <CommandItem
              value={ANY}
              onSelect={() => {
                onSelect(undefined);
              }}
            >
              <CheckIcon
                aria-hidden="true"
                className={cn('size-4', value === undefined ? 'opacity-100' : 'opacity-0')}
              />
              {t('any')}
            </CommandItem>
          ) : null}
          {keys.map((entry) => {
            const label = keyLabel(entry.key, entry.labels);
            return (
              <CommandItem
                key={entry.key}
                value={entry.key}
                keywords={[label]}
                onSelect={() => {
                  onSelect(entry.key);
                }}
              >
                <CheckIcon
                  aria-hidden="true"
                  className={cn('size-4', entry.key === value ? 'opacity-100' : 'opacity-0')}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{label}</span>
                  <span className="text-muted-foreground truncate font-mono text-xs">
                    {entry.key}
                  </span>
                </span>
                {entry.active ? null : (
                  <span className="text-muted-foreground text-xs">{t('inactive')}</span>
                )}
              </CommandItem>
            );
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

/** A select over the key vocabulary with search, for filters. */
export function KeyCombobox({
  id,
  keys,
  value,
  onChange,
  placeholder,
  allowAny = false,
}: {
  id: string;
  keys: readonly RequirementKeyDefinition[];
  value: string | undefined;
  onChange: (key: string | undefined) => void;
  placeholder: string;
  allowAny?: boolean;
}) {
  const keyLabel = useKeyLabel();
  const [open, setOpen] = useState(false);
  const current = keys.find((entry) => entry.key === value);
  const text =
    value === undefined
      ? placeholder
      : current === undefined
        ? value
        : keyLabel(current.key, current.labels);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          className="max-w-72 min-w-52 justify-between font-normal"
        >
          <span className="truncate">{text}</span>
          <ChevronsUpDownIcon aria-hidden="true" className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <KeyOptionList
          keys={keys}
          value={value}
          allowAny={allowAny}
          onSelect={(key) => {
            onChange(key);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
