'use client';

import type { TermListParams } from '@pintell/api-client';
import { TERM_KINDS, type Term, type TermKind } from '@pintell/contracts';
import {
  DataTable,
  EmptyState,
  PageHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { FilterBar, SearchFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { rememberNames } from '@/features/experts/term-names';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat, type Formatters } from '@/lib/format/use-format';
import { enumParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { AddTermForm } from './add-term-form';
import { directoryHref, TERM_FILTER } from './term-links';

const PARAMS = { kind: enumParam(TERM_KINDS), q: textParam };

/** The API's cap for one type-ahead page; the note below the table says when it is reached. */
const LIMIT = 100;

function useTermColumns(kind: TermKind, format: Formatters): ColumnDef<Term>[] {
  const t = useTranslations('consoleExperts.terms');
  return useMemo(
    () => [
      {
        id: 'name',
        header: t('name'),
        // A value no profile uses would open an empty directory, so it is plain text.
        cell: ({ row }) =>
          row.original.usage === 0 ? (
            row.original.name
          ) : (
            <Link
              href={directoryHref(kind, row.original.id)}
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              {row.original.name}
            </Link>
          ),
      },
      {
        id: 'usage',
        header: t('usage'),
        meta: { headerClassName: 'w-32 text-right', cellClassName: 'text-right tabular-nums' },
        cell: ({ row }) => format.number(row.original.usage),
      },
    ],
    [t, kind, format],
  );
}

/**
 * The six shared vocabularies (L-55): browse values with their usage, open the directory
 * filtered by one, add a value. Kind and search live in the URL.
 */
export function TermsView() {
  const t = useTranslations('consoleExperts');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(PARAMS);
  const kind = params.kind ?? 'job';
  const listQuery: TermListParams = { kind, q: params.q, limit: LIMIT };
  const query = useQuery({
    queryKey: queryKeys.terms.list(listQuery),
    queryFn: async ({ signal }) => {
      const response = await api.console.terms.list(listQuery, { signal });
      // The directory can then name a value opened from here without asking again.
      rememberNames(
        TERM_FILTER[kind],
        response.items.map((term) => ({ value: term.id, name: term.name })),
      );
      return response;
    },
    placeholderData: keepPreviousData,
  });
  const columns = useTermColumns(kind, format);
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const items = query.data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('terms.title')} description={t('terms.description')} />
      <Tabs
        value={kind}
        onValueChange={(next) => {
          const chosen = TERM_KINDS.find((item) => item === next);
          if (chosen !== undefined) {
            setParams({ kind: chosen === 'job' ? undefined : chosen, q: undefined });
          }
        }}
      >
        <TabsList aria-label={t('terms.kinds')}>
          {TERM_KINDS.map((item) => (
            <TabsTrigger key={item} value={item}>
              {t(`termKinds.${item}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent
          value={kind}
          className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <div className="flex min-w-0 flex-col gap-3">
            <FilterBar
              active={params.q !== undefined}
              onClear={() => {
                setParams({ q: undefined });
              }}
            >
              <SearchFilter
                label={t('terms.search')}
                placeholder={t('terms.searchPlaceholder')}
                value={params.q}
                onChange={onSearch}
              />
            </FilterBar>
            {query.isError && query.data === undefined ? (
              <QueryError error={query.error} onRetry={() => void query.refetch()} />
            ) : (
              <DataTable
                caption={t('terms.caption', { kind: t(`termKinds.${kind}`) })}
                columns={columns}
                data={items}
                getRowId={(row) => row.id}
                loading={query.isPending || query.isPlaceholderData}
                loadingLabel={tList('loading')}
                emptyState={
                  <EmptyState
                    title={
                      params.q === undefined
                        ? t('terms.empty')
                        : t('terms.noMatch', { text: params.q })
                    }
                  />
                }
              />
            )}
            {items.length >= LIMIT ? (
              <p className="text-muted-foreground text-xs">
                {t('terms.limited', { count: LIMIT })}
              </p>
            ) : null}
          </div>
          <AddTermForm key={kind} kind={kind} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
