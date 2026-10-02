'use client';

import type { HarvestFailure } from '@pintell/contracts';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import { useTranslations } from 'next-intl';

import { ErrorDetail } from '@/components/data/error-detail';
import { ModuleLink } from '@/features/content-shared/content-links';
import { explorerDocumentHref } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';

/** Shown in full on hover; the table keeps a line per document. */
const URL_CHARS = 80;

/** The latest harvest attempts that produced no readable text, newest first. */
export function HarvestFailures({
  failures,
  format,
}: {
  failures: readonly HarvestFailure[];
  format: Formatters;
}) {
  const t = useTranslations('consoleIngestion.operations.harvest.failures');
  const tStatus = useTranslations('enums.documentStatus');
  const tKind = useTranslations('enums.documentKind');
  if (failures.length === 0) {
    return <p className="text-muted-foreground text-sm">{t('empty')}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableCaption className="sr-only">{t('title')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('lastAttempt')}</TableHead>
            <TableHead>{t('status')}</TableHead>
            <TableHead>{t('document')}</TableHead>
            <TableHead className="text-right">{t('attempts')}</TableHead>
            <TableHead>{t('nextAttempt')}</TableHead>
            <TableHead>{t('error')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {failures.map((failure) => (
            <TableRow key={failure.documentId}>
              <TableCell className="text-xs whitespace-nowrap">
                {failure.lastAttemptAt === null ? null : (
                  <time dateTime={failure.lastAttemptAt}>
                    {format.dateTime(failure.lastAttemptAt)}
                  </time>
                )}
              </TableCell>
              <TableCell className="text-xs">
                {failure.unopenedArchive ? t('unopenedArchive') : tStatus(failure.status)}
                {failure.httpStatus === null ? null : (
                  <span className="text-muted-foreground">
                    {' · '}
                    {t('httpStatus', { status: failure.httpStatus })}
                  </span>
                )}
              </TableCell>
              <TableCell className="max-w-md text-xs">
                <ModuleLink
                  module="explorer"
                  href={explorerDocumentHref(failure.documentId)}
                  className="font-semibold"
                >
                  {tKind(failure.kind)}
                </ModuleLink>
                {failure.url === null ? null : (
                  <span className="text-muted-foreground block break-all" title={failure.url}>
                    {failure.url.length > URL_CHARS
                      ? `${failure.url.slice(0, URL_CHARS)}…`
                      : failure.url}
                  </span>
                )}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                {format.number(failure.attempts)}
              </TableCell>
              <TableCell className="text-xs whitespace-nowrap">
                {failure.nextAttemptAt === null ? (
                  <span className="text-muted-foreground">{t('settled')}</span>
                ) : (
                  <time dateTime={failure.nextAttemptAt}>
                    {format.dateTime(failure.nextAttemptAt)}
                  </time>
                )}
              </TableCell>
              <TableCell>
                <ErrorDetail message={failure.lastError} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
