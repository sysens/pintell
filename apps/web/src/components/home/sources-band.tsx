import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { ArrowRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { Link } from '@/i18n/navigation';
import { formatInstant } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

import { sectionLinkClass } from './section-heading';

/**
 * Where the data comes from, said without naming a bank: the notices are the
 * development banks' own public ones, how many sources are connected, how many
 * tenders are open and when the mirror last synchronised. Which banks, and
 * under which licences, is the data-sources page's to say; this links to it.
 * The non-affiliation notice sits here, with the claim it qualifies.
 */
export async function SourcesBand({
  stats,
  locale,
}: {
  stats: TenderStats | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome.sources');
  if (stats === null || stats.sources.length === 0) {
    return null;
  }
  const synced =
    stats.lastSyncedAt === null
      ? null
      : formatInstant(stats.lastSyncedAt, locale, DEFAULT_TIME_ZONE);
  const figures = [
    { label: t('connected'), value: formatNumber(stats.sources.length, locale) },
    { label: t('openNow'), value: formatNumber(stats.openNotices, locale) },
    {
      label: t('lastSyncLabel'),
      value: synced === null ? t('never') : `${synced.date}, ${synced.time}`,
    },
  ];
  return (
    <section aria-labelledby="sources-heading" className="bg-subtle border-b">
      <Container className="flex flex-col gap-6 py-10 lg:flex-row lg:items-start lg:gap-12 lg:py-12">
        <div className="flex max-w-sm shrink-0 flex-col gap-2">
          <h2 id="sources-heading" className="text-lg">
            {t('title')}
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed">{t('lead')}</p>
          <p className="text-muted-foreground text-xs leading-relaxed">{t('disclaimer')}</p>
          <Link href={routes.dataSources} className={sectionLinkClass}>
            {t('details')}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <dl className="grid flex-1 gap-3 sm:grid-cols-3">
          {figures.map((figure) => (
            <div
              key={figure.label}
              className="bg-card flex flex-col gap-1.5 rounded-lg border p-4 shadow-xs"
            >
              <dt className="text-muted-foreground text-xs">{figure.label}</dt>
              <dd className="text-heading text-lg font-bold tracking-[-0.01em] tabular-nums">
                {figure.value}
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
