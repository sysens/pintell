import type { ProjectDocument } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@pintell/ui';
import { ChevronRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { ExternalLink } from '@/components/common/external-link';
import { formatCalendarDate } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { groupDocuments } from '@/lib/market/project-documents';

interface Labels {
  title: string;
  type: string;
  language: string;
  date: string;
  pdf: string;
  text: string;
  recordPage: string;
}

function describe(document: ProjectDocument, locale: Locale): string {
  return [
    document.type === null ? null : upstreamLabel(locale, 'documentType', document.type),
    document.language === null
      ? null
      : upstreamLabel(locale, 'documentLanguage', document.language),
  ]
    .filter((part) => part !== null)
    .join(' · ');
}

function Links({ document, labels }: { document: ProjectDocument; labels: Labels }) {
  return (
    <span className="flex flex-wrap gap-x-3 text-xs">
      {document.pdfUrl === null ? null : (
        <ExternalLink href={document.pdfUrl}>{labels.pdf}</ExternalLink>
      )}
      {document.textUrl === null ? null : (
        <ExternalLink href={document.textUrl}>{labels.text}</ExternalLink>
      )}
      {document.pageUrl === null ? null : (
        <ExternalLink href={document.pageUrl}>{labels.recordPage}</ExternalLink>
      )}
    </span>
  );
}

function DocumentTable({
  documents,
  locale,
  labels,
}: {
  documents: readonly ProjectDocument[];
  locale: Locale;
  labels: Labels;
}) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{labels.title}</TableHead>
            <TableHead>{labels.type}</TableHead>
            <TableHead>{labels.language}</TableHead>
            <TableHead>{labels.date}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((document) => (
            <TableRow key={document.id}>
              <TableCell className="max-w-md whitespace-normal">
                <span className="font-semibold">{document.title}</span>
                <Links document={document} labels={labels} />
              </TableCell>
              <TableCell className="whitespace-normal">
                {document.type === null
                  ? '—'
                  : upstreamLabel(locale, 'documentType', document.type)}
              </TableCell>
              <TableCell>
                {document.language === null
                  ? '—'
                  : upstreamLabel(locale, 'documentLanguage', document.language)}
              </TableCell>
              <TableCell>
                {document.date === null ? '—' : formatCalendarDate(document.date, locale)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Fold({
  summary,
  open,
  children,
}: {
  summary: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group border-t">
      <summary className="text-foreground hover:bg-muted flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-sm font-medium">
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 transition-transform group-open:rotate-90"
        />
        {summary}
      </summary>
      {children}
    </details>
  );
}

/**
 * The project's documents in three groups (legacy `ProjectDocumentsPanel`):
 * the current version of what a bidder reads; older republications of those,
 * listed by date because they share one title; and the administrative
 * record, one click away.
 */
export async function ProjectDocuments({
  documents,
  locale,
}: {
  documents: readonly ProjectDocument[];
  locale: Locale;
}) {
  const t = await getTranslations('webCompanies.project');
  if (documents.length === 0) {
    return <p className="text-muted-foreground p-4 text-sm">{t('noDocuments')}</p>;
  }
  const { primary, revisions, secondary } = groupDocuments(documents);
  const labels: Labels = {
    title: t('documentsTitle'),
    type: t('documentType'),
    language: t('documentLanguage'),
    date: t('documentDate'),
    pdf: t('pdf'),
    text: t('text'),
    recordPage: t('recordPage'),
  };
  return (
    <div className="flex flex-col">
      {primary.length === 0 ? null : (
        <DocumentTable documents={primary} locale={locale} labels={labels} />
      )}
      {revisions.length === 0 ? null : (
        <Fold summary={t('olderRevisions', { count: revisions.length })} open={false}>
          <ul className="flex flex-col divide-y px-4 pb-2">
            {revisions.map((document) => (
              <li
                key={document.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-semibold">
                    {document.date === null
                      ? t('undatedRevision')
                      : formatCalendarDate(document.date, locale)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {describe(document, locale)}
                  </span>
                </span>
                <Links document={document} labels={labels} />
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {secondary.length === 0 ? null : (
        <Fold
          summary={t('otherDocuments', { count: secondary.length })}
          open={primary.length === 0}
        >
          <DocumentTable documents={secondary} locale={locale} labels={labels} />
        </Fold>
      )}
    </div>
  );
}
