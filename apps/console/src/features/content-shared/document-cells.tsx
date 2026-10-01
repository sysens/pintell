'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ErrorDetail } from '@/components/data/error-detail';
import type { Formatters } from '@/lib/format/use-format';

import { ExternalLink, ModuleLink, NoticeLink } from './content-links';
import { documentName, type ContentFormatters } from './format';
import { explorerProjectHref, organizationHref, reviewHref } from './links';
import { OpenDocumentButton } from './open-document';
import { DocumentStageBadge, DocumentStatusBadge } from './status-badges';

/** Bytes are stored for these statuses, so the file can be opened from our storage. */
export function hasStoredFile(document: Pick<ConsoleDocument, 'status'>): boolean {
  return document.status === 'fetched' || document.status === 'no_text';
}

export function DocumentFileCell({
  document,
  href,
}: {
  document: ConsoleDocument;
  href: string | null;
}) {
  const name = documentName(document);
  return (
    <div className="flex max-w-80 min-w-56 flex-col gap-0.5">
      {href === null ? (
        <span className="font-semibold break-all">{name}</span>
      ) : (
        <Link
          href={href}
          className="text-foreground font-semibold break-all underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      )}
      {document.linkContext === null ? null : (
        <span className="text-muted-foreground line-clamp-2 text-xs" title={document.linkContext}>
          {document.linkContext}
        </span>
      )}
      <span className="text-muted-foreground font-mono text-[0.6875rem] break-all">
        {document.contentType === null ? document.id : `${document.id} · ${document.contentType}`}
      </span>
    </div>
  );
}

export function DocumentStateCell({ document }: { document: ConsoleDocument }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <DocumentStatusBadge status={document.status} />
      <DocumentStageBadge stage={document.stage} />
    </div>
  );
}

export function DocumentOriginCell({ document }: { document: ConsoleDocument }) {
  const t = useTranslations('consolePipeline.shared.document');
  const tOrigin = useTranslations('enums.documentOrigin');
  return (
    <div className="flex max-w-48 flex-col gap-0.5 text-xs">
      <span>{tOrigin(document.origin)}</span>
      {document.ownerOrganizationId === null ? null : (
        <ModuleLink
          module="organizations"
          href={organizationHref(document.ownerOrganizationId)}
          className="font-mono break-all"
        >
          {t('owner', { id: document.ownerOrganizationId })}
        </ModuleLink>
      )}
    </div>
  );
}

/** What was stored: size, pages, text, and which parser read it. */
export function DocumentContentCell({
  document,
  content,
}: {
  document: ConsoleDocument;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.shared.document');
  const facts = [
    document.sizeBytes === null ? null : content.bytes(document.sizeBytes),
    document.pageCount === null ? null : t('pages', { count: document.pageCount }),
    document.textChars === null ? null : t('chars', { count: document.textChars }),
    document.hasTextLayer === null
      ? null
      : document.hasTextLayer
        ? t('textLayer')
        : t('noTextLayer'),
    document.parser === null ? null : t('parser', { parser: document.parser }),
  ].filter((fact) => fact !== null);
  if (facts.length === 0) {
    return <span className="text-muted-foreground text-xs">{t('notRead')}</span>;
  }
  return (
    <ul className="flex min-w-36 flex-col text-xs whitespace-nowrap tabular-nums">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

/** Fetch bookkeeping: attempts, the host's answer, when, and what went wrong. */
export function DocumentFetchCell({
  document,
  format,
}: {
  document: ConsoleDocument;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.shared.document');
  return (
    <div className="flex min-w-40 flex-col gap-1 text-xs">
      <span className="tabular-nums">
        {t('attempts', { count: document.attempts })}
        {document.httpStatus === null ? null : ` · ${t('http', { status: document.httpStatus })}`}
      </span>
      <span className="text-muted-foreground whitespace-nowrap">
        {document.fetchedAt === null ? (
          t('notFetched')
        ) : (
          <time dateTime={document.fetchedAt}>
            {t('fetchedAt', { date: format.dateTime(document.fetchedAt) })}
          </time>
        )}
      </span>
      {document.lastError === null ? null : (
        <div className="flex flex-col gap-0.5">
          <span className="text-muted-foreground font-semibold">{t('lastError')}</span>
          <ErrorDetail message={document.lastError} />
        </div>
      )}
      {document.parseError === null ? null : (
        <div className="flex flex-col gap-0.5">
          <span className="text-muted-foreground font-semibold">{t('parseError')}</span>
          <ErrorDetail message={document.parseError} />
        </div>
      )}
    </div>
  );
}

/** Every notice linking the document (one file is often shared), and its projects. */
export function DocumentNoticesCell({ document }: { document: ConsoleDocument }) {
  const t = useTranslations('consolePipeline.shared.document');
  if (document.noticeIds.length === 0) {
    return <span className="text-muted-foreground text-xs">{t('noNotices')}</span>;
  }
  return (
    <div className="flex max-w-48 flex-col gap-1">
      <ul className="flex flex-wrap gap-x-2 gap-y-0.5">
        {document.noticeIds.map((noticeId) => (
          <li key={noticeId}>
            <NoticeLink noticeId={noticeId} />
          </li>
        ))}
      </ul>
      {document.projectIds.length === 0 ? null : (
        <ul className="text-muted-foreground flex flex-wrap gap-x-2 text-[0.6875rem]">
          {document.projectIds.map((projectId) => (
            <li key={projectId}>
              <ModuleLink
                module="explorer"
                href={explorerProjectHref(projectId)}
                className="font-mono"
              >
                {projectId}
              </ModuleLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function DocumentRequirementsCell({
  document,
  format,
}: {
  document: ConsoleDocument;
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.shared.document');
  const count = format.number(document.requirements);
  if (document.requirements === 0) {
    return <span className="text-muted-foreground">{count}</span>;
  }
  return (
    <ModuleLink
      module="review"
      href={reviewHref({ documentId: document.id })}
      className="font-semibold"
      label={`${count} ${t('requirementsLink')}`}
    >
      {count}
    </ModuleLink>
  );
}

export function DocumentActionsCell({ document }: { document: ConsoleDocument }) {
  const t = useTranslations('consolePipeline.shared.document');
  return (
    <div className="flex flex-col items-start gap-1.5">
      {hasStoredFile(document) ? (
        <OpenDocumentButton documentId={document.id} name={documentName(document)} />
      ) : null}
      {document.url === null ? null : (
        <ExternalLink href={document.url} className="text-xs whitespace-nowrap">
          {t('upstream')}
        </ExternalLink>
      )}
    </div>
  );
}
