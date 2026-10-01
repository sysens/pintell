'use client';

import type { ConsoleUser } from '@pintell/contracts';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { QueryError } from '@/components/feedback/query-error';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';

import { PersonCell } from './access-labels';

/** Keystrokes settle for this long before the search runs. */
const SEARCH_DEBOUNCE_MS = 300;
const RESULT_LIMIT = 20;

function useDebouncedText(text: string): string {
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
 * Searches every signed-up person by name or e-mail (not only people who already have
 * console access, or nobody new could ever be given any). The results are a listbox:
 * arrow keys move, Enter picks; `hide` leaves out people the action does not apply to.
 */
export function PersonSearch({
  operatorId,
  hide,
  emptyLabel,
  pending,
  pendingLabel,
  onPick,
}: {
  operatorId: string;
  hide: (user: ConsoleUser) => boolean;
  /** Shown when the search finds nobody the action applies to. */
  emptyLabel: string;
  pending: boolean;
  pendingLabel: string;
  onPick: (user: ConsoleUser) => void;
}) {
  const t = useTranslations('consoleAccess.add');
  const api = useApi();
  const [text, setText] = useState('');
  const q = useDebouncedText(text.trim());
  const params = { q, everyone: true, pageSize: RESULT_LIMIT };
  const query = useQuery({
    queryKey: queryKeys.users.list(params),
    queryFn: ({ signal }) => api.console.users.list(params, { signal }),
    enabled: q !== '',
    placeholderData: keepPreviousData,
  });
  const candidates: ConsoleUser[] =
    q === '' ? [] : (query.data?.items ?? []).filter((user) => !hide(user));
  const status =
    q === ''
      ? t('prompt')
      : query.isPending || query.isPlaceholderData
        ? t('searching')
        : candidates.length === 0
          ? emptyLabel
          : null;

  return (
    <Command shouldFilter={false} loop label={t('results')} className="rounded-md border">
      <CommandInput
        value={text}
        maxLength={200}
        placeholder={t('placeholder')}
        aria-label={t('search')}
        disabled={pending}
        onValueChange={setText}
      />
      <CommandList aria-busy={pending}>
        {query.isError && q !== '' ? (
          <div className="p-3">
            <QueryError error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : status === null ? (
          <CommandGroup heading={t('results')}>
            {candidates.map((user) => (
              <CommandItem
                key={user.id}
                value={user.id}
                disabled={pending}
                onSelect={() => {
                  onPick(user);
                }}
              >
                <PersonCell user={user} you={user.id === operatorId} />
              </CommandItem>
            ))}
          </CommandGroup>
        ) : (
          <p className="text-muted-foreground px-3 py-6 text-center text-sm" role="status">
            {status}
          </p>
        )}
      </CommandList>
      {pending ? (
        <p className="text-muted-foreground border-t px-3 py-2 text-xs" role="status">
          {pendingLabel}
        </p>
      ) : null}
    </Command>
  );
}
