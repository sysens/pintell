import type { TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';

import { dim, sectionLinkClass } from './section-heading';

/** The live figures side by side across the page as large numbers, or a plain note when they cannot be read. */
async function Figures({ stats, locale }: { stats: TenderStats | null; locale: Locale }) {
  const t = await getTranslations('webHome.stats');
  if (stats === null) {
    return <p className="text-muted-foreground text-sm lg:col-span-2">{t('unavailable')}</p>;
  }
  const since = stats.earliestPublishedOn?.slice(0, 4) ?? null;
  const figures = [
    { key: 'open', label: t('openNotices'), value: stats.openNotices, note: null },
    {
      key: 'total',
      label: t('totalNotices'),
      value: stats.totalNotices,
      note: since === null ? null : t('since', { year: since }),
    },
    { key: 'countries', label: t('countries'), value: stats.countries, note: null },
  ];
  return (
    <section aria-labelledby="figures-heading" className="mt-6 lg:col-span-2">
      <h3 id="figures-heading" className="label-mono text-muted-foreground border-b pb-3">
        {t('title')}
      </h3>
      <dl className="grid sm:grid-cols-3">
        {figures.map((figure) => (
          <div
            key={figure.key}
            className="flex flex-col gap-3 border-b py-8 sm:border-b-0 sm:border-l sm:px-8 sm:first:border-l-0 sm:first:pl-0"
          >
            <dt className="text-muted-foreground order-2 text-[0.9375rem]">
              {figure.label}
              {figure.note === null ? null : <span>{`, ${figure.note}`}</span>}
            </dt>
            <dd className="text-display text-heading order-1 text-[3.25rem] leading-none tabular-nums sm:text-[3.5rem] lg:text-[5rem] xl:text-[6rem]">
              {formatNumber(figure.value, locale)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * The first white section after the hero's glow: what Pintell does in two
 * sentences beside a two-tone headline, a link to the about page, and below
 * both the live figures (open tenders, notices kept, countries) side by side
 * across the page as large numbers.
 */
export async function Manifesto({ stats, locale }: { stats: TenderStats | null; locale: Locale }) {
  const t = await getTranslations('webHome.manifesto');
  return (
    <section aria-labelledby="manifesto-heading" className="bg-background">
      <Container className="grid gap-10 pt-6 pb-20 lg:grid-cols-2 lg:gap-16 lg:pb-28">
        <h2
          id="manifesto-heading"
          className="text-display text-heading text-[2.25rem] sm:text-[3rem] lg:text-[3.5rem]"
        >
          {t.rich('title', { dim })}
        </h2>
        <div className="flex flex-col items-start gap-5">
          <p className="text-foreground max-w-xl text-lg leading-snug font-medium sm:text-xl">
            {t('body')}
          </p>
          <p className="text-foreground max-w-xl text-lg leading-snug font-medium sm:text-xl">
            {t('proof')}
          </p>
          <Link href={routes.about} className={sectionLinkClass}>
            {t('about')}
          </Link>
        </div>
        <Figures stats={stats} locale={locale} />
      </Container>
    </section>
  );
}
