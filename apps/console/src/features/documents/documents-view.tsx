'use client';

import type { ConsoleDocumentListParams } from '@pintell/api-client';
import {
  DOCUMENT_KINDS,
  DOCUMENT_ORIGINS,
  DOCUMENT_STAGES,
  DOCUMENT_STATUSES,
  noticeIdSchema,
  projectIdSchema,
  type ConsoleDocument,
} from '@pintell/contracts';
import { DataTable, EmptyState, PageHeader } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { useListPagination } from '@/components/data/list-pagination';
import { FilterBar, SearchFilter, SelectFilter } from '@/components/data/list-filters';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { useCanOpen } from '@/features/content-shared/content-links';
import { useDocumentColumns } from '@/features/content-shared/document-columns';
import { useContentFormat } from '@/features/content-shared/format';
import { IdFilter } from '@/features/content-shared/id-filter';
import { explorerDocumentHref } from '@/features/content-shared/links';
import { MultiSelectFilter } from '@/features/content-shared/multi-select-filter';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { enumListParam, joinList, schemaParam } from '@/lib/url-state/list-params';
import { enumParam, pageParam, textParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

/** `with`: a PDF with a text layer; `without`: a scan, to be read by OCR or not at all. */
const TEXT_LAYERS = ['with', 'without'] as const;

const PARAMS = {
  status: enumListParam(DOCUMENT_STATUSES),
  kind: enumListParam(DOCUMENT_KINDS),
  stage: enumListParam(DOCUMENT_STAGES),
  origin: enumParam(DOCUMENT_ORIGINS),
  noticeId: schemaParam(noticeIdSchema),
  projectId: schemaParam(projectIdSchema),
  textLayer: enumParam(TEXT_LAYERS),
  q: textParam,
  page: pageParam,
};

function nonEmpty<V>(values: V[]): V[] | undefined {
  return values.length === 0 ? undefined : values;
}

/**
 * Stored documents (L-48): fetch and parse state, retries, the notices linking each one;
 * filtered by notice or project, and by whether a text layer was found (legacy filters).
 */
export function DocumentsView() {
  const t = useTranslations('consolePipeline.documents');
  const tMore = useTranslations('consoleLayout.content.documents');
  const tEnums = useTranslations('enums');
  const tList = useTranslations('consoleLayout.list');
  const api = useApi();
  const format = useFormat();
  const content = useContentFormat();
  const canOpen = useCanOpen();
  const [params, setParams] = useUrlParams(PARAMS);
  const status = PARAMS.status.split(params.status);
  const kind = PARAMS.kind.split(params.kind);
  const stage = PARAMS.stage.split(params.stage);
  const listQuery: ConsoleDocumentListParams = {
    status: nonEmpty(status),
    kind: nonEmpty(kind),
    stage: nonEmpty(stage),
    origin: params.origin,
    noticeId: params.noticeId,
    projectId: params.projectId,
    hasTextLayer: params.textLayer === undefined ? undefined : params.textLayer === 'with',
    q: params.q,
    page: params.page,
  };
  const query = useQuery({
    queryKey: queryKeys.documents.list(listQuery),
    queryFn: ({ signal }) => api.console.documents.list(listQuery, { signal }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;

  const canExplore = canOpen('explorer');
  const noticeFilter = params.noticeId;
  const projectFilter = params.projectId;
  const documentHref = useCallback(
    (document: ConsoleDocument) =>
      canExplore
        ? explorerDocumentHref(document.id, {
            noticeId:
              noticeFilter !== undefined && document.noticeIds.includes(noticeFilter)
                ? noticeFilter
                : undefined,
            projectId:
              projectFilter !== undefined && document.projectIds.includes(projectFilter)
                ? projectFilter
                : undefined,
          })
        : null,
    [canExplore, noticeFilter, projectFilter],
  );
  const columns = useDocumentColumns(format, content, { variant: 'full', documentHref });

  const onSearch = useCallback(
    (q: string | undefined) => {
      setParams({ q }, { history: 'replace' });
    },
    [setParams],
  );
  const { pagination, summary } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );
  const filtered =
    params.status !== undefined ||
    params.kind !== undefined ||
    params.stage !== undefined ||
    params.origin !== undefined ||
    params.noticeId !== undefined ||
    params.projectId !== undefined ||
    params.textLayer !== undefined ||
    params.q !== undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('title')} description={t('description')} />
      <FilterBar
        active={filtered}
        onClear={() => {
          setParams({
            status: undefined,
            kind: undefined,
            stage: undefined,
            origin: undefined,
            noticeId: undefined,
            projectId: undefined,
            textLayer: undefined,
            q: undefined,
          });
        }}
      >
        <SearchFilter
          label={t('search')}
          placeholder={t('searchPlaceholder')}
          value={params.q}
          onChange={onSearch}
        />
        <MultiSelectFilter
          label={t('status')}
          options={DOCUMENT_STATUSES.map((value) => ({
            value,
            label: tEnums(`documentStatus.${value}`),
          }))}
          selected={status}
          onChange={(values) => {
            setParams({ status: joinList(values) });
          }}
        />
        <MultiSelectFilter
          label={t('stage')}
          options={DOCUMENT_STAGES.map((value) => ({
            value,
            label: tEnums(`documentStage.${value}`),
          }))}
          selected={stage}
          onChange={(values) => {
            setParams({ stage: joinList(values) });
          }}
        />
        <MultiSelectFilter
          label={t('kind')}
          options={DOCUMENT_KINDS.map((value) => ({
            value,
            label: tEnums(`documentKind.${value}`),
          }))}
          selected={kind}
          onChange={(values) => {
            setParams({ kind: joinList(values) });
          }}
        />
        <SelectFilter
          label={t('origin')}
          value={params.origin}
          options={DOCUMENT_ORIGINS.map((value) => ({
            value,
            label: tEnums(`documentOrigin.${value}`),
          }))}
          onChange={(origin) => {
            setParams({ origin });
          }}
        />
        <IdFilter
          label={t('notice')}
          placeholder={t('noticePlaceholder')}
          invalidMessage={t('noticeInvalid')}
          schema={noticeIdSchema}
          value={params.noticeId}
          onChange={(noticeId) => {
            setParams({ noticeId });
          }}
        />
        <IdFilter
          label={tMore('project')}
          placeholder={tMore('projectPlaceholder')}
          invalidMessage={tMore('projectInvalid')}
          schema={projectIdSchema}
          value={params.projectId}
          onChange={(projectId) => {
            setParams({ projectId });
          }}
        />
        <SelectFilter
          label={tMore('textLayer')}
          value={params.textLayer}
          options={TEXT_LAYERS.map((value) => ({ value, label: tMore(`textLayerValue.${value}`) }))}
          onChange={(textLayer) => {
            setParams({ textLayer });
          }}
        />
      </FilterBar>
      {query.isError && data !== undefined ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      {query.isError && data === undefined ? (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption={t('caption')}
          columns={columns}
          data={data?.items ?? []}
          getRowId={(row) => row.id}
          loading={query.isPending || query.isPlaceholderData}
          loadingLabel={tList('loading')}
          pagination={pagination}
          summary={summary}
          emptyState={<EmptyState title={filtered ? t('emptyFiltered') : t('empty')} />}
        />
      )}
    </div>
  );
}
