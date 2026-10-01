'use client';

import type { ConsoleNoticeDetail } from '@pintell/contracts';
import { Badge, Button, PageHeader } from '@pintell/ui';
import { useQuery } from '@tanstack/react-query';
import { PencilIcon, SparklesIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ConfirmActionButton } from '@/components/feedback/confirm-action-button';
import { StaleDataNotice } from '@/components/feedback/stale-data-notice';
import { ExternalLink, useCanOpen } from '@/features/content-shared/content-links';
import { BackLink, DetailPending } from '@/features/content-shared/detail-state';
import { documentsHref, explorerNoticeHref, reviewHref } from '@/features/content-shared/links';
import { StageBadge } from '@/features/content-shared/status-badges';
import { queryKeys } from '@/lib/api/query-keys';
import { useApi } from '@/lib/api/use-api';
import { useFormat } from '@/lib/format/use-format';
import { enumParam } from '@/lib/url-state/params';
import { useUrlParams } from '@/lib/url-state/use-url-params';

import { BODY_VIEWS, NoticeBody } from './notice-body';
import { ClassificationCard, ContactCard, NoticeFactsCard, RecordCard } from './notice-facts';
import { useDeleteNotice } from './use-delete-notice';
import { useResanitize } from './use-resanitize';

const VIEW_PARAMS = { view: enumParam(BODY_VIEWS) };

/** Where else this notice can be looked at, for the modules the operator holds. */
function RelatedLinks({ notice }: { notice: ConsoleNoticeDetail }) {
  const t = useTranslations('consolePipeline.notices.detail');
  const canOpen = useCanOpen();
  const links = [
    canOpen('explorer')
      ? { key: 'explorer', href: explorerNoticeHref(notice.id, notice.projectId ?? undefined) }
      : null,
    canOpen('review') ? { key: 'requirements', href: reviewHref({ noticeId: notice.id }) } : null,
    canOpen('documents')
      ? { key: 'documents', href: documentsHref({ noticeId: notice.id }) }
      : null,
  ].filter((link) => link !== null);
  return (
    <nav aria-label={t('related')} className="flex flex-wrap items-center gap-2">
      {links.map((link) => (
        <Button key={link.key} asChild variant="outline" size="sm">
          <Link href={link.href}>
            {link.key === 'explorer'
              ? t('openExplorer')
              : link.key === 'requirements'
                ? t('openRequirements')
                : t('openDocuments')}
          </Link>
        </Button>
      ))}
      {notice.sourceUrl === null ? null : (
        <ExternalLink href={notice.sourceUrl} className="text-sm">
          {t('openSource')}
        </ExternalLink>
      )}
    </nav>
  );
}

/** Edit and delete, for a notice an operator entered (a bank's notice belongs to its sync). */
function ManualActions({ notice }: { notice: ConsoleNoticeDetail }) {
  const t = useTranslations('consolePipeline.notices.detail');
  const remove = useDeleteNotice(notice.id);
  return (
    <>
      <Button asChild variant="outline" size="sm">
        <Link href={`/notices/${encodeURIComponent(notice.id)}/edit`}>
          <PencilIcon aria-hidden="true" />
          {t('edit')}
        </Link>
      </Button>
      <ConfirmActionButton
        mutation={remove}
        variables={undefined}
        icon={<Trash2Icon aria-hidden="true" />}
        label={t('delete')}
        title={t('deleteTitle', { id: notice.id })}
        description={t('deleteBody')}
        destructive
      />
    </>
  );
}

/**
 * One notice (L-49): its facts, the raw contact fields and the body as raw, sanitised or
 * rendered (the choice is kept in the URL), with a re-sanitise action. A notice an operator
 * entered also shows who added it, and can be edited or deleted.
 */
export function NoticeDetailView({ id }: { id: string }) {
  const t = useTranslations('consolePipeline.notices');
  const tEnums = useTranslations('enums');
  const api = useApi();
  const format = useFormat();
  const [params, setParams] = useUrlParams(VIEW_PARAMS);
  const query = useQuery({
    queryKey: queryKeys.notices.detail(id),
    queryFn: ({ signal }) => api.console.notices.get(id, { signal }),
  });
  const resanitize = useResanitize(id);
  const back = <BackLink href="/notices" label={t('detail.back')} />;

  if (query.data === undefined) {
    return (
      <DetailPending
        error={query.isError ? query.error : null}
        onRetry={() => void query.refetch()}
        header={back}
      />
    );
  }

  const notice = query.data;
  return (
    <div className="flex flex-col gap-4">
      {back}
      <PageHeader
        title={notice.title === '' ? notice.id : notice.title}
        meta={
          <>
            <span className="font-mono">{notice.id}</span>
            <span>
              {notice.source === 'other' && notice.funderName !== null
                ? notice.funderName
                : tEnums(`sourceShort.${notice.source}`)}
            </span>
            {notice.provenance === 'manual' ? (
              <Badge variant="outline">{t('list.provenanceManual')}</Badge>
            ) : null}
            <StageBadge stage={notice.stage} />
            <span>{tEnums(`categoryShort.${notice.category}`)}</span>
            <span className="text-muted-foreground tabular-nums">
              {t('detail.sizes', {
                raw: format.number(notice.rawChars),
                sanitized: format.number(notice.sanitizedChars),
              })}
            </span>
            {notice.createdBy === null ? null : (
              <span>
                {t('detail.addedBy', { name: notice.createdBy.name ?? notice.createdBy.id })}
              </span>
            )}
          </>
        }
        actions={
          <>
            {notice.provenance === 'manual' ? <ManualActions notice={notice} /> : null}
            <ConfirmActionButton
              mutation={resanitize}
              variables={undefined}
              icon={<SparklesIcon aria-hidden="true" />}
              label={t('resanitize.button')}
              title={t('resanitize.confirmTitle', { id: notice.id })}
              description={t('resanitize.confirmBody')}
            />
          </>
        }
      />
      {query.isError ? (
        <StaleDataNotice error={query.error} updatedAt={query.dataUpdatedAt} />
      ) : null}
      <RelatedLinks notice={notice} />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 xl:col-span-2">
          <NoticeBody
            notice={notice}
            view={params.view ?? 'sanitized'}
            onViewChange={(view) => {
              setParams({ view }, { history: 'replace' });
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <NoticeFactsCard notice={notice} format={format} />
          <ClassificationCard notice={notice} format={format} />
          <ContactCard notice={notice} />
          <RecordCard notice={notice} format={format} />
        </div>
      </div>
    </div>
  );
}
