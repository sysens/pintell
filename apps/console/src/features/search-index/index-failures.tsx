'use client';

import { idSchema, noticeIdSchema, type IndexStatusReport } from '@pintell/contracts';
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
import { SectionCard } from '@/components/data/section-card';
import { ModuleLink, NoticeLink } from '@/features/content-shared/content-links';
import { explorerDocumentHref } from '@/features/content-shared/links';
import type { Formatters } from '@/lib/format/use-format';

type Failure = IndexStatusReport['failed'][number];

/** The failed source as a link where a screen shows it: notices and documents. */
function SourceCell({ failure }: { failure: Failure }) {
  const plain = <span className="font-mono text-xs break-all">{failure.sourceId}</span>;
  switch (failure.sourceType) {
    case 'notice':
      return noticeIdSchema.safeParse(failure.sourceId).success ? (
        <NoticeLink noticeId={failure.sourceId} />
      ) : (
        plain
      );
    case 'document':
      return idSchema.safeParse(failure.sourceId).success ? (
        <ModuleLink
          module="explorer"
          href={explorerDocumentHref(failure.sourceId)}
          className="font-mono text-xs"
        >
          {failure.sourceId}
        </ModuleLink>
      ) : (
        plain
      );
    case 'award':
      return plain;
  }
}

/** The most recent sources the indexer gave up on, newest first. */
export function IndexFailuresCard({
  failures,
  format,
}: {
  failures: readonly Failure[];
  format: Formatters;
}) {
  const t = useTranslations('consolePipeline.searchIndex.failures');
  const tType = useTranslations('enums.chunkSourceType');
  return (
    <SectionCard title={t('title')} description={t('description')} flush>
      {failures.length === 0 ? (
        <p className="text-muted-foreground p-4 text-sm">{t('empty')}</p>
      ) : (
        <Table>
          <TableCaption className="sr-only">{t('title')}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('updated')}</TableHead>
              <TableHead>{t('sourceType')}</TableHead>
              <TableHead>{t('source')}</TableHead>
              <TableHead>{t('error')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {failures.map((failure) => (
              <TableRow key={`${failure.sourceType}:${failure.sourceId}`}>
                <TableCell className="text-xs whitespace-nowrap">
                  <time dateTime={failure.updatedAt}>{format.dateTime(failure.updatedAt)}</time>
                </TableCell>
                <TableCell className="text-xs">{tType(failure.sourceType)}</TableCell>
                <TableCell>
                  <SourceCell failure={failure} />
                </TableCell>
                <TableCell>
                  <ErrorDetail message={failure.error} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SectionCard>
  );
}
