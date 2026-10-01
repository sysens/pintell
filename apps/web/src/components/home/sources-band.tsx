import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { ArrowRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { FunderMark } from '@/components/tenders/funder-mark';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { Link } from '@/i18n/navigation';
import { formatInstant } from '@/lib/format/dates';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

import { sectionLinkClass } from './section-heading';

/**
 * The mirrored banks as a band under the hero: each bank's logo and name, how
 * many notices it holds, how many are open and when it was last synchronised.
 * A bank that has never synchronised says so.
 */
export async function SourcesBand({
  stats,
  locale,
}: {
  stats: TenderStats | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome.sources');
  const enums = await getTranslations('enums');
  if (stats === null || stats.sources.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="sources-heading" className="bg-subtle border-b">
      <Container className="flex flex-col gap-6 py-10 lg:flex-row lg:items-start lg:gap-12 lg:py-12">
        <div className="flex max-w-xs shrink-0 flex-col gap-2">
          <h2 id="sources-heading" className="text-lg">
            {t('title')}
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed">{t('lead')}</p>
          <Link href={routes.dataSources} className={sectionLinkClass}>
            {t('details')}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <ul className="grid flex-1 gap-3 sm:grid-cols-3">
          {stats.sources.map((source) => {
            const synced =
              source.lastSyncedAt === null
                ? null
                : formatInstant(source.lastSyncedAt, locale, DEFAULT_TIME_ZONE);
            return (
              <li
                key={source.source}
                className="bg-card flex flex-col gap-3 rounded-lg border p-4 shadow-xs"
              >
                <div className="flex items-start gap-3">
                  <FunderMark source={source.source} />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-heading text-sm leading-snug font-semibold">
                      {enums(`source.${source.source}`)}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {t('open', { count: formatNumber(source.openNotices, locale) })}
                    </p>
                  </div>
                </div>
                <p className="text-heading text-xl font-bold tracking-[-0.01em] tabular-nums">
                  {t('notices', { count: source.notices })}
                </p>
                <p className="text-muted-foreground mt-auto border-t pt-2 text-xs">
                  {synced === null
                    ? t('never')
                    : t('lastSync', { time: `${synced.date}, ${synced.time}` })}
                </p>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
