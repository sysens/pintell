import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import { formatNumber } from '@/lib/format/numbers';

/** Three live figures under the hero search, or a plain note when they cannot be read. */
export async function HeroFigures({
  stats,
  locale,
}: {
  stats: TenderStats | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome');
  if (stats === null) {
    return <p className="text-muted-foreground text-sm">{t('stats.unavailable')}</p>;
  }
  const since = stats.earliestPublishedOn?.slice(0, 4) ?? null;
  const figures = [
    { key: 'open', label: t('stats.openNotices'), value: stats.openNotices, note: null },
    { key: 'countries', label: t('stats.countries'), value: stats.countries, note: null },
    {
      key: 'total',
      label: t('stats.totalNotices'),
      value: stats.totalNotices,
      note: since === null ? null : t('stats.since', { year: since }),
    },
  ];
  return (
    <section aria-labelledby="hero-figures" className="border-t pt-6">
      <h2 id="hero-figures" className="sr-only">
        {t('hero.figuresLabel')}
      </h2>
      <dl className="grid grid-cols-3 gap-4 sm:gap-8">
        {figures.map((figure) => (
          <div key={figure.key} className="flex min-w-0 flex-col gap-1">
            <dt className="text-muted-foreground order-2 text-xs leading-snug font-medium sm:text-[0.8125rem]">
              {figure.label}
              {figure.note === null ? null : (
                <span className="block font-normal">{figure.note}</span>
              )}
            </dt>
            <dd className="text-heading order-1 text-2xl leading-none font-bold tracking-[-0.02em] tabular-nums sm:text-[2rem]">
              {formatNumber(figure.value, locale)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
