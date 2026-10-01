'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, type ReactNode } from 'react';

import { ToneBadge } from '@/components/data/tone-badge';
import { useHasModule } from '@/lib/access/context';
import type { Formatters } from '@/lib/format/use-format';
import { useUpstreamLabel } from '@/lib/i18n/use-upstream-label';

/** Where a notice opens: the explorer, else the notices screen, else nowhere (plain text). */
export function useNoticeHref(): (noticeId: string) => string | null {
  const explorer = useHasModule('explorer');
  const notices = useHasModule('notices');
  return useCallback(
    (noticeId: string) => {
      const id = encodeURIComponent(noticeId);
      if (explorer) {
        return `/explorer/notices/${id}`;
      }
      return notices ? `/notices/${id}` : null;
    },
    [explorer, notices],
  );
}

export interface SourceRef {
  noticeId: string;
  sourceDocumentId: string | null;
}

/** Where a quote was read: its document in the explorer, else the notice it belongs to. */
export function useSourceHref(): (row: SourceRef) => string | null {
  const explorer = useHasModule('explorer');
  const noticeHref = useNoticeHref();
  return useCallback(
    (row: SourceRef) =>
      row.sourceDocumentId !== null && explorer
        ? `/explorer/documents/${encodeURIComponent(row.sourceDocumentId)}`
        : noticeHref(row.noticeId),
    [explorer, noticeHref],
  );
}

export interface NoticeSummary {
  noticeId: string;
  noticeTitle: string;
  noticeCountry: string | null;
  noticeDeadlineDate: string | null;
}

/** Title, id (a link when a module can open it), country and deadline of a notice. */
export function NoticeCell({
  notice,
  format,
  action,
}: {
  notice: NoticeSummary;
  format: Formatters;
  /** A control next to the id, e.g. "only this notice". */
  action?: ReactNode;
}) {
  const t = useTranslations('consoleReview.shared');
  const countryLabel = useUpstreamLabel('country');
  const href = useNoticeHref()(notice.noticeId);
  const meta = [
    notice.noticeCountry === null ? null : countryLabel(notice.noticeCountry),
    notice.noticeDeadlineDate === null
      ? null
      : t('deadline', { date: format.calendarDate(notice.noticeDeadlineDate) }),
  ].filter((part) => part !== null);
  const title = notice.noticeTitle.trim() === '' ? t('untitled') : notice.noticeTitle;
  return (
    <div className="flex max-w-72 min-w-48 flex-col gap-0.5">
      <span className="line-clamp-2 text-sm font-semibold" title={title}>
        {title}
      </span>
      <span className="flex items-center gap-1">
        {href === null ? (
          <span className="font-mono text-xs">{notice.noticeId}</span>
        ) : (
          <Link
            href={href}
            className="text-foreground font-mono text-xs underline-offset-4 hover:underline"
          >
            {notice.noticeId}
          </Link>
        )}
        {action}
      </span>
      {meta.length === 0 ? null : (
        <span className="text-muted-foreground text-xs">{meta.join(' · ')}</span>
      )}
    </div>
  );
}

/** The source of a quote: the document (explorer) or the notice body. */
export function SourceLink({ row, action }: { row: SourceRef; action?: ReactNode }) {
  const t = useTranslations('consoleReview.shared');
  const explorer = useHasModule('explorer');
  const noticeHref = useNoticeHref();
  const documentId = row.sourceDocumentId;
  const href =
    documentId === null
      ? noticeHref(row.noticeId)
      : explorer
        ? `/explorer/documents/${encodeURIComponent(documentId)}`
        : null;
  const label = documentId === null ? t('noticeBody') : t('document');
  return (
    <span className="flex max-w-40 flex-col">
      <span className="flex items-center gap-1">
        {href === null ? (
          <span className="text-sm">{label}</span>
        ) : (
          <Link href={href} className="text-foreground text-sm underline-offset-4 hover:underline">
            {label}
          </Link>
        )}
        {action}
      </span>
      {documentId === null ? null : (
        <span className="text-muted-foreground font-mono text-xs break-all">{documentId}</span>
      )}
    </span>
  );
}

/** Marks a requirement read from an organization's private upload, which only it sees. */
export function PrivateUploadMarker({ organizationId }: { organizationId: string | null }) {
  const t = useTranslations('consoleReview.shared');
  const canOpen = useHasModule('organizations');
  if (organizationId === null) {
    return null;
  }
  return (
    <span className="flex flex-col items-start gap-0.5">
      <ToneBadge tone="info">{t('privateUpload')}</ToneBadge>
      {canOpen ? (
        <Link
          href={`/organizations/${encodeURIComponent(organizationId)}`}
          className="text-foreground text-xs underline-offset-4 hover:underline"
        >
          {t('ownerOrganization')}
        </Link>
      ) : null}
    </span>
  );
}
