'use client';

import type { ConsoleRequirementListParams } from '@pintell/api-client';
import {
  reviewRequirementBodySchema,
  type ConsoleRequirement,
  type ReviewDecision,
} from '@pintell/contracts';
import { Button, EmptyState, PageHeader, Pagination, Skeleton } from '@pintell/ui';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { FileTextIcon, KeyboardIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';

import { SectionCard } from '@/components/data/section-card';
import { useListPagination } from '@/components/data/list-pagination';
import { QueryError } from '@/components/feedback/query-error';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { pageParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { useSourceHref } from '../shared/notice-cell';
import { useKeyLabel } from '../shared/use-requirement-keys';
import { NOTE_MAX, QueueDetail } from './queue-detail';
import { byConfidence, selectedIndex, stepFrom, successorOf } from './queue-model';
import { QueueTable } from './queue-table';
import { ShortcutHelp } from './shortcut-help';
import { useQueueKeyboard, type QueueCommand } from './use-queue-keyboard';
import { useReviewDecision } from './use-review-decision';

const PARAMS = { page: pageParam };
const PAGE_SIZE = 50;

/**
 * The human review queue (L-31): pending requirements, lowest confidence first, decided
 * from the keyboard. A decision removes the row at once and selects the next one.
 */
export function ReviewQueueView() {
  const t = useTranslations('consoleReview.queue');
  const tValue = useTranslations('consoleLayout.value');
  const tPage = useTranslations('common.pagination');
  const api = useApi();
  const format = useFormat();
  const keyLabel = useKeyLabel();
  const sourceHref = useSourceHref();
  const helpId = useId();
  const [params, setParams] = useUrlParams(PARAMS);
  const query: ConsoleRequirementListParams = {
    reviewStatus: ['pending'],
    pageSize: PAGE_SIZE,
    page: params.page,
  };
  const listKey = queryKeys.requirements.list(query);
  const list = useQuery({
    queryKey: listKey,
    queryFn: ({ signal }) => api.console.requirements.list(query, { signal }),
    placeholderData: keepPreviousData,
  });
  const review = useReviewDecision(listKey);
  const data = list.data;
  const rows = useMemo(() => byConfidence(data?.items ?? []), [data]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const index = selectedIndex(rows, chosenId);
  const selected = rows[index];
  // The note belongs to one row; moving the selection starts a fresh one.
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const note = selected !== undefined && draft?.id === selected.id ? draft.text : '';
  const [helpOpen, setHelpOpen] = useState(false);
  const { pagination } = useListPagination(
    data === undefined ? undefined : { ...data, count: data.items.length },
    (page) => {
      setParams({ page });
    },
  );

  const decide = (row: ConsoleRequirement, decision: ReviewDecision) => {
    const text = row.id === selected?.id ? note.trim() : '';
    const body = reviewRequirementBodySchema.safeParse(
      text === '' ? { decision } : { decision, note: text },
    );
    if (!body.success) {
      return;
    }
    if (row.id === selected?.id) {
      setChosenId(successorOf(rows, row.id));
    }
    setDraft(null);
    review.mutate({ row, decision: body.data.decision, note: body.data.note });
  };

  const run = (command: QueueCommand) => {
    switch (command) {
      case 'next':
      case 'previous':
        setChosenId(stepFrom(rows, index, command === 'next' ? 1 : -1));
        return;
      case 'approve':
      case 'reject':
        if (selected !== undefined) {
          decide(selected, command === 'approve' ? 'approved' : 'rejected');
        }
        return;
      case 'open': {
        const href = selected === undefined ? null : sourceHref(selected);
        if (href !== null) {
          window.open(href, '_blank', 'noopener,noreferrer');
        }
        return;
      }
      case 'help':
        setHelpOpen((open) => !open);
        return;
    }
  };
  useQueueKeyboard(run);

  const announcement =
    selected === undefined
      ? ''
      : t('announce', {
          position: index + 1,
          count: rows.length,
          key: keyLabel(selected.key, selected.labels),
          notice: selected.noticeId,
          confidence: tValue('percent', {
            value: format.number(Math.round(selected.confidence * 100)),
          }),
        });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t('title')}
        description={t('description')}
        meta={
          data === undefined ? null : (
            <span className="font-semibold">{t('remaining', { count: data.total })}</span>
          )
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/review/summaries">
                <FileTextIcon aria-hidden="true" />
                {t('summaries')}
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-expanded={helpOpen}
              aria-controls={helpId}
              onClick={() => {
                setHelpOpen((open) => !open);
              }}
            >
              <KeyboardIcon aria-hidden="true" />
              {t('shortcuts.toggle')}
            </Button>
          </>
        }
      />
      {helpOpen ? <ShortcutHelp id={helpId} /> : null}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {list.isError && data !== undefined ? (
        <StaleDataNotice error={list.error} updatedAt={list.dataUpdatedAt} />
      ) : null}
      {list.isError && data === undefined ? (
        <QueryError error={list.error} onRetry={() => void list.refetch()} />
      ) : data === undefined ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-10" />
          <Skeleton className="h-64" />
        </div>
      ) : rows.length === 0 && data.total > 0 ? (
        // Decisions emptied a later page while earlier pages still hold rows.
        <EmptyState
          title={t('remaining', { count: data.total })}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setParams({ page: undefined });
              }}
            >
              {tPage('first')}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title={t('empty')}
          description={t('emptyBody')}
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/review">{t('openAudit')}</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <SectionCard title={t('listTitle')} description={t('sortNote')} flush>
            <QueueTable
              rows={rows}
              selectedId={selected?.id ?? null}
              onSelect={setChosenId}
              onDecide={decide}
              decisionsBlocked={note.trim().length > NOTE_MAX}
              format={format}
            />
            {pagination === undefined ? null : (
              <div className="border-t px-4 py-3">
                <Pagination {...pagination} />
              </div>
            )}
          </SectionCard>
          {selected === undefined ? null : (
            <div className="xl:sticky xl:top-20">
              <QueueDetail
                row={selected}
                note={note}
                onNoteChange={(text) => {
                  setDraft({ id: selected.id, text });
                }}
                onDecide={(decision) => {
                  decide(selected, decision);
                }}
                format={format}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
