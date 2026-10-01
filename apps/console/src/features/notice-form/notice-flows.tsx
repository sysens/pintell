'use client';

import { isApiRequestError } from '@pintell/api-client';
import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { Button, EmptyState, PageHeader, Skeleton } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { QueryError } from '@/components/feedback/query-error';
import { noticeInspectorHref } from '@/features/content-shared/links';
import { queryKeys } from '@/lib/api/query-keys';

import { useNoticeFormApi } from './api-context';
import { emptyDraft } from './empty-draft';
import { NoticeFormBreadcrumb } from './form-breadcrumb';
import { NoticeForm } from './notice-form';
import { draftFromRecord } from './record-draft';

export interface NoticeFlowProps {
  onSaved: (notice: ConsoleNoticeDetail) => void;
  onLeave: () => void;
}

/** Adding a tender: a blank form. */
export function NoticeCreateFlow({ onSaved, onLeave }: NoticeFlowProps) {
  const t = useTranslations('consoleNoticeForm');
  const [initialDraft] = useState(emptyDraft);
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader
        breadcrumb={<NoticeFormBreadcrumb noticeId={null} current={t('page.create')} />}
        title={t('page.createTitle')}
        description={t('page.createDescription')}
      />
      <NoticeForm
        noticeId={null}
        initialDraft={initialDraft}
        bankNumber="editable"
        documents={[]}
        onSaved={onSaved}
        onLeave={onLeave}
      />
    </div>
  );
}

function EditFrame({ id, children }: { id: string; children: ReactNode }) {
  const t = useTranslations('consoleNoticeForm');
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader
        breadcrumb={<NoticeFormBreadcrumb noticeId={id} current={t('page.edit')} />}
        title={t('meta.edit')}
      />
      {children}
    </div>
  );
}

/**
 * Editing a manual notice: the record as the API returns it becomes the draft. A bank
 * notice (the API answers `conflict`) is refused here with a way back: its sync owns it.
 */
export function NoticeEditFlow({ id, onSaved, onLeave }: NoticeFlowProps & { id: string }) {
  const t = useTranslations('consoleNoticeForm');
  const api = useNoticeFormApi();
  const query = useQuery({
    queryKey: queryKeys.notices.manual(id),
    queryFn: ({ signal }) => api.notices.manual(id, { signal }),
  });
  const error = query.isError ? query.error : null;
  const refused =
    query.data?.provenance === 'feed' ||
    (error !== null && isApiRequestError(error) && error.code === 'conflict');

  if (refused || (error !== null && isApiRequestError(error) && error.code === 'not_found')) {
    return (
      <EditFrame id={id}>
        <EmptyState
          title={refused ? t('page.feedTitle') : t('page.notFound')}
          description={refused ? t('page.feedBody') : undefined}
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={refused ? noticeInspectorHref(id) : '/notices'}>
                {refused ? t('page.backToNotice') : t('page.back')}
              </Link>
            </Button>
          }
        />
      </EditFrame>
    );
  }
  if (query.data === undefined) {
    return (
      <EditFrame id={id}>
        {error === null ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-64" />
            <Skeleton className="h-40" />
          </div>
        ) : (
          <QueryError error={error} onRetry={() => void query.refetch()} />
        )}
      </EditFrame>
    );
  }

  const record = query.data;
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      <PageHeader
        breadcrumb={<NoticeFormBreadcrumb noticeId={record.id} current={t('page.edit')} />}
        eyebrow={t('page.editEyebrow', { id: record.id })}
        title={record.fields.title}
        description={t('page.editDescription')}
      />
      <NoticeForm
        key={record.id}
        noticeId={record.id}
        initialDraft={draftFromRecord(record)}
        bankNumber={record.bankNoticeNumber === null ? 'hidden' : 'locked'}
        documents={record.documents}
        onSaved={onSaved}
        onLeave={onLeave}
      />
    </div>
  );
}
