'use client';

import type { RequirementKeyListParams } from '@pintell/api-client';
import { REQUIREMENT_GROUPS } from '@pintell/contracts';
import { Checkbox, DataTable, EmptyState, Label, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useId } from 'react';

import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { enumParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { useKeyColumns } from './key-columns';
import { CreateKeyButton } from './key-dialogs';

const FLAG = ['true'] as const;

const PARAMS = {
  q: textParam,
  group: enumParam(REQUIREMENT_GROUPS),
  pendingOnly: enumParam(FLAG),
  includeInactive: enumParam(FLAG),
};

function FlagFilter({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex h-8 items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(state) => {
          onChange(state === true);
        }}
      />
      <Label htmlFor={id} className="text-sm font-normal">
        {label}
      </Label>
    </div>
  );
}

/**
 * The requirement-key vocabulary (R9, L-33): every key with its labels, usage and status;
 * create, edit, merge an `other:` key into the vocabulary, delete an unused one.
 */
export function RequirementKeysView() {
  const t = useTranslations('consoleReview.keys');
  const tGroup = useTranslations('enums.requirementGroup');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(PARAMS);
  const query: RequirementKeyListParams = {
    q: params.q,
    group: params.group,
    pendingOnly: params.pendingOnly === 'true' ? true : undefined,
    includeInactive: params.includeInactive === 'true' ? true : undefined,
  };
  const list = useQuery({
    queryKey: queryKeys.requirementKeys.list(query),
    queryFn: ({ signal }) => api.console.requirementKeys.list(query, { signal }),
    placeholderData: keepPreviousData,
  });
  const columns = useKeyColumns(format);
  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const data = list.data;
  const filtered =
    params.q !== undefined ||
    params.group !== undefined ||
    params.pendingOnly !== undefined ||
    params.includeInactive !== undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('description')} actions={<CreateKeyButton />} />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({
            q: undefined,
            group: undefined,
            pendingOnly: undefined,
            includeInactive: undefined,
          });
        }}
      >
        <SearchFilter
          label={t('filter.search')}
          placeholder={t('filter.searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <SelectFilter
          label={t('filter.group')}
          value={params.group}
          options={REQUIREMENT_GROUPS.map((value) => ({ value, label: tGroup(value) }))}
          onChange={(group) => {
            setParams({ group });
          }}
        />
        <FlagFilter
          label={t('filter.pendingOnly')}
          checked={params.pendingOnly === 'true'}
          onChange={(checked) => {
            setParams({ pendingOnly: checked ? 'true' : undefined });
          }}
        />
        <FlagFilter
          label={t('filter.includeInactive')}
          checked={params.includeInactive === 'true'}
          onChange={(checked) => {
            setParams({ includeInactive: checked ? 'true' : undefined });
          }}
        />
      </FilterBar>
      {list.isError && data !== undefined ? (
        <StaleDataNotice error={list.error} updatedAt={list.dataUpdatedAt} />
      ) : null}
      {list.isError && data === undefined ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.key}
          loading={list.isPending || list.isPlaceholderData}
          loadingLabel={tList('loading')}
          summary={data === undefined ? undefined : t('count', { count: data.items.length })}
          emptyState={<EmptyState title={t('empty')} />}
        />
      )}
    </div>
  );
}
