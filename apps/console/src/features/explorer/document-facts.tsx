'use client';

import type { ConsoleDocument } from '@pintell/contracts';
import { KeyValueList } from '@pintell/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ErrorDetail } from '@/components/data/error-detail';
import { SectionCard } from '@/components/data/section-card';
import { ExternalLink, ModuleLink } from '@/features/content-shared/content-links';
import type { ContentFormatters } from '@/features/content-shared/format';
import {
  explorerNoticeHref,
  explorerProjectHref,
  organizationHref,
} from '@/features/content-shared/links';
import { DocumentStageBadge, DocumentStatusBadge } from '@/features/content-shared/status-badges';
import type { Formatters } from '@/lib/format/use-format';

/** Everything stored about one document: where it came from, how it was fetched and read. */
export function DocumentFactsCard({
  document,
  format,
  content,
}: {
  document: ConsoleDocument;
  format: Formatters;
  content: ContentFormatters;
}) {
  const t = useTranslations('consolePipeline.explorer.document');
  const tEnums = useTranslations('enums');
  const tDoc = useTranslations('consolePipeline.shared.document');
  const textLayer =
    document.hasTextLayer === null
      ? null
      : document.hasTextLayer
        ? tDoc('textLayer')
        : tDoc('noTextLayer');
  return (
    <SectionCard title={t('facts')}>
      <KeyValueList
        items={[
          {
            id: 'id',
            label: t('id'),
            value: <span className="font-mono text-xs">{document.id}</span>,
          },
          { id: 'filename', label: t('filename'), value: document.filename },
          {
            id: 'url',
            label: t('url'),
            value:
              document.url === null ? null : (
                <ExternalLink href={document.url} className="text-xs">
                  {document.url}
                </ExternalLink>
              ),
          },
          { id: 'context', label: t('linkContext'), value: document.linkContext },
          { id: 'kind', label: t('kind'), value: tEnums(`documentKind.${document.kind}`) },
          {
            id: 'state',
            label: t('state'),
            value: (
              <span className="flex flex-wrap gap-1.5">
                <DocumentStatusBadge status={document.status} />
                <DocumentStageBadge stage={document.stage} />
              </span>
            ),
          },
          { id: 'origin', label: t('origin'), value: tEnums(`documentOrigin.${document.origin}`) },
          {
            id: 'owner',
            label: t('owner'),
            value:
              document.ownerOrganizationId === null ? null : (
                <ModuleLink
                  module="organizations"
                  href={organizationHref(document.ownerOrganizationId)}
                  className="font-mono text-xs"
                >
                  {document.ownerOrganizationId}
                </ModuleLink>
              ),
          },
          { id: 'type', label: t('contentType'), value: document.contentType },
          {
            id: 'size',
            label: t('size'),
            value: document.sizeBytes === null ? null : content.bytes(document.sizeBytes),
          },
          {
            id: 'pages',
            label: t('pages'),
            value: document.pageCount === null ? null : format.number(document.pageCount),
          },
          {
            id: 'chars',
            label: t('textChars'),
            value: document.textChars === null ? null : format.number(document.textChars),
          },
          { id: 'layer', label: t('textLayer'), value: textLayer },
          { id: 'parser', label: t('parser'), value: document.parser },
          {
            id: 'parseError',
            label: t('parseError'),
            value:
              document.parseError === null ? null : <ErrorDetail message={document.parseError} />,
          },
          { id: 'attempts', label: t('attempts'), value: format.number(document.attempts) },
          {
            id: 'http',
            label: t('httpStatus'),
            value: document.httpStatus === null ? null : String(document.httpStatus),
          },
          {
            id: 'lastError',
            label: t('lastError'),
            value:
              document.lastError === null ? null : <ErrorDetail message={document.lastError} />,
          },
          {
            id: 'fetched',
            label: t('fetchedAt'),
            value:
              document.fetchedAt === null
                ? tDoc('notFetched')
                : format.dateTime(document.fetchedAt),
          },
          { id: 'created', label: t('createdAt'), value: format.dateTime(document.createdAt) },
        ]}
      />
    </SectionCard>
  );
}

/** Every notice and project linking the document: one file is often shared by several. */
export function LinkedNoticesCard({ document }: { document: ConsoleDocument }) {
  const t = useTranslations('consolePipeline.explorer.document');
  return (
    <SectionCard title={t('linkedTitle', { count: document.noticeIds.length })}>
      {document.noticeIds.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('noLinks')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {document.noticeIds.map((noticeId) => (
            <li key={noticeId}>
              <Link
                href={explorerNoticeHref(noticeId)}
                className="text-foreground font-mono text-xs underline-offset-4 hover:underline"
              >
                {noticeId}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {document.projectIds.length === 0 ? null : (
        <div className="mt-3 flex flex-col gap-1 border-t pt-3">
          <h3 className="text-muted-foreground text-xs font-semibold">{t('projects')}</h3>
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {document.projectIds.map((projectId) => (
              <li key={projectId}>
                <Link
                  href={explorerProjectHref(projectId)}
                  className="text-foreground font-mono text-xs underline-offset-4 hover:underline"
                >
                  {projectId}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </SectionCard>
  );
}
