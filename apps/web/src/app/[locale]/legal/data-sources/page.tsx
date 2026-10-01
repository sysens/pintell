import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@pintell/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { LegalDocument } from '@/components/legal/legal-document';
import { serverEnv } from '@/env/server';
import { resolveLocale } from '@/i18n/params';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { createServerApi } from '@/lib/api/server';
import { formatInstant } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/legal/data-sources'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webLegal.sources' });
  return pageMetadata({
    locale,
    path: routes.dataSources,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

/** The live state of each mirrored publisher, from `GET /v1/tenders/stats`. */
async function FreshnessTable({ stats, locale }: { stats: TenderStats | null; locale: Locale }) {
  const t = await getTranslations('webLegal.sources');
  const enums = await getTranslations('enums');
  if (stats === null) {
    return <p className="text-muted-foreground">{t('unavailable')}</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableCaption className="sr-only">{t('tableCaption')}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{t('source')}</TableHead>
            <TableHead className="text-right">{t('notices')}</TableHead>
            <TableHead className="text-right">{t('open')}</TableHead>
            <TableHead>{t('lastSync')}</TableHead>
            <TableHead>{t('lastRun')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {stats.sources.map((source) => {
            const synced =
              source.lastSyncedAt === null
                ? null
                : formatInstant(source.lastSyncedAt, locale, DEFAULT_TIME_ZONE);
            return (
              <TableRow key={source.source}>
                <TableCell className="font-semibold">
                  {enums(`sourceShort.${source.source}`)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(source.notices, locale)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(source.openNotices, locale)}
                </TableCell>
                <TableCell>
                  {synced === null ? t('never') : `${synced.date}, ${synced.time}`}
                </TableCell>
                <TableCell>
                  {source.lastRunStatus === null
                    ? t('never')
                    : enums(`syncRunStatus.${source.lastRunStatus}`)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

export default async function DataSourcesPage({
  params,
}: PageProps<'/[locale]/legal/data-sources'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webLegal.sources');
  const contactEmail = serverEnv().CONTACT_EMAIL;
  const api = await createServerApi({ tags: ['stats'] });
  const stats = await settle('sources.stats', api.tenders.stats());
  return (
    <LegalDocument
      locale={locale}
      title={t('title')}
      intro={t('intro')}
      sections={[
        { id: 'worldbank', title: t('worldbankTitle'), body: <p>{t('worldbankBody')}</p> },
        { id: 'adb', title: t('adbTitle'), body: <p>{t('adbBody')}</p> },
        { id: 'ebrd', title: t('ebrdTitle'), body: <p>{t('ebrdBody')}</p> },
        {
          id: 'freshness',
          title: t('freshnessTitle'),
          body: (
            <div className="flex flex-col gap-3">
              <p>{t('freshnessBody')}</p>
              <FreshnessTable stats={stats} locale={locale} />
            </div>
          ),
        },
        { id: 'added', title: t('addedTitle'), body: <p>{t('addedBody')}</p> },
        {
          id: 'corrections',
          title: t('correctionsTitle'),
          body: (
            <p>
              {t('correctionsBody')}{' '}
              {contactEmail === undefined ? null : (
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-foreground decoration-border-strong hover:decoration-foreground font-medium underline underline-offset-4"
                >
                  {t('correctionsContact', { email: contactEmail })}
                </a>
              )}
            </p>
          ),
        },
      ]}
    />
  );
}
