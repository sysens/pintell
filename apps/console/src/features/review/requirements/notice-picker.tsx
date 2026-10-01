'use client';

import {
  Button,
  cn,
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

/** The value cmdk reports for the "any tender" entry; no notice id contains spaces. */
const ANY = 'any tender';
const SEARCH_DEBOUNCE_MS = 300;

function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text]);
  return settled;
}

/**
 * The tender filter of the audit (legacy `requirements/notices/` dropdown): only tenders
 * that have requirements are offered, most recently read first, searched by id or title
 * on the server, so a choice never leads to an empty list.
 */
export function NoticePicker({
  id,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  value: string | undefined;
  placeholder: string;
  onChange: (noticeId: string | undefined) => void;
}) {
  const t = useTranslations('consoleReview.requirements.noticePicker');
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const q = useSettled(text.trim());
  const params = q === '' ? {} : { q };
  const query = useQuery({
    queryKey: [...queryKeys.requirements.all, 'notices', params],
    queryFn: ({ signal }) => api.console.requirements.notices(params, { signal }),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const items = query.data?.items ?? [];
  const current = items.find((item) => item.noticeId === value);
  const label =
    value === undefined
      ? placeholder
      : current === undefined || current.title === ''
        ? value
        : current.title;
  const status = query.isError
    ? t('failed')
    : query.isPending || text.trim() !== q
      ? t('loading')
      : items.length === 0
        ? t('empty')
        : null;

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
          <span className="truncate">{label}</span>
          <ChevronsUpDownIcon aria-hidden="true" className="opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 p-0">
        <Command shouldFilter={false}>
          <CommandInput
            value={text}
            maxLength={200}
            placeholder={t('search')}
            aria-label={t('search')}
            onValueChange={setText}
          />
          <CommandList className="max-h-72">
            <CommandGroup>
              <CommandItem
                value={ANY}
                onSelect={() => {
                  onChange(undefined);
                  setOpen(false);
                }}
              >
                <CheckIcon
                  aria-hidden="true"
                  className={cn('size-4', value === undefined ? 'opacity-100' : 'opacity-0')}
                />
                {t('any')}
              </CommandItem>
              {items.map((item) => (
                <CommandItem
                  key={item.noticeId}
                  value={item.noticeId}
                  onSelect={() => {
                    onChange(item.noticeId);
                    setOpen(false);
                  }}
                >
                  <CheckIcon
                    aria-hidden="true"
                    className={cn('size-4', item.noticeId === value ? 'opacity-100' : 'opacity-0')}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">
                      {item.title === '' ? item.noticeId : item.title}
                    </span>
                    <span className="text-muted-foreground truncate font-mono text-xs">
                      {item.noticeId}
                    </span>
                  </span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {t('count', { count: item.requirements })}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            {status === null ? null : (
              <p role="status" className="text-muted-foreground px-3 py-4 text-center text-sm">
                {status}
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
