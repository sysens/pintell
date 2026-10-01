import { IconTile, StatTile } from '@pintell/ui';
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CoinsIcon,
  MailIcon,
  QuoteIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { MarketingHeader } from '@/components/common/marketing-header';
import { Container } from '@/components/layout/container';
import { serverEnv } from '@/env/server';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { createServerApi } from '@/lib/api/server';
import { formatNumber } from '@/lib/format/numbers';
import { settle } from '@/lib/observability';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/about'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webPages.about' });
  return pageMetadata({
    locale,
    path: routes.about,
    title: t('metaTitle'),
    description: t('metaDescription'),
  });
}

const linkClass =
  'text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 rounded-sm text-sm font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2 sm:min-h-0';

/** What Pintell is, how it treats evidence, where the data comes from, with the live figures. */
export default async function AboutPage({ params }: PageProps<'/[locale]/about'>) {
  const locale = await resolveLocale(params);
  const t = await getTranslations('webPages.about');
  const home = await getTranslations('webHome.stats');
  const contactEmail = serverEnv().CONTACT_EMAIL;
  const api = await createServerApi({ tags: ['home'] });
  const stats = await settle('about.stats', api.tenders.stats());
  const principles = [
    { key: 'quotes', icon: QuoteIcon, text: t('principleQuotes') },
    { key: 'deadlines', icon: CalendarClockIcon, text: t('principleDeadlines') },
    { key: 'currency', icon: CoinsIcon, text: t('principleCurrency') },
    { key: 'privacy', icon: ShieldCheckIcon, text: t('principlePrivacy') },
  ];
  return (
    <div className="bg-canvas flex-1">
      <MarketingHeader eyebrow={t('eyebrow')} title={t('title')} description={t('lead')} />
      <Container className="flex flex-col gap-16 py-12 lg:gap-20 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <section aria-labelledby="about-what" className="flex flex-col gap-4">
            <h2 id="about-what" className="text-[1.625rem] tracking-[-0.02em]">
              {t('whatTitle')}
            </h2>
            <p className="text-foreground max-w-prose text-base leading-relaxed">{t('whatBody')}</p>
          </section>
          {stats === null ? null : (
            <section aria-labelledby="about-figures" className="flex flex-col gap-3">
              <h2
                id="about-figures"
                className="text-muted-foreground text-xs font-semibold tracking-[0.06em] uppercase"
              >
                {home('title')}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <StatTile
                  label={home('openNotices')}
                  value={formatNumber(stats.openNotices, locale)}
                />
                <StatTile label={home('countries')} value={formatNumber(stats.countries, locale)} />
                <StatTile
                  className="col-span-2"
                  label={home('totalNotices')}
                  value={formatNumber(stats.totalNotices, locale)}
                  description={
                    stats.earliestPublishedOn === null
                      ? undefined
                      : home('since', { year: stats.earliestPublishedOn.slice(0, 4) })
                  }
                />
              </div>
            </section>
          )}
        </div>
        <section aria-labelledby="about-principles" className="flex flex-col gap-6">
          <h2 id="about-principles" className="text-[1.625rem] tracking-[-0.02em] sm:text-[2rem]">
            {t('principlesTitle')}
          </h2>
          <ul className="bg-border grid gap-px overflow-hidden rounded-xl border sm:grid-cols-2">
            {principles.map(({ key, icon: Icon, text }) => (
              <li key={key} className="bg-card flex gap-4 p-6">
                <IconTile variant="soft" aria-hidden="true">
                  <Icon />
                </IconTile>
                <p className="text-foreground text-sm leading-relaxed">{text}</p>
              </li>
            ))}
          </ul>
        </section>
        <div className="grid gap-6 md:grid-cols-2">
          <section
            aria-labelledby="about-sources"
            className="bg-card flex flex-col gap-3 rounded-xl border p-6 shadow-xs"
          >
            <h2 id="about-sources" className="text-lg">
              {t('sourcesTitle')}
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">{t('sourcesBody')}</p>
            <Link href={routes.dataSources} className={linkClass}>
              {t('sourcesLink')}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          </section>
          {contactEmail === undefined ? null : (
            <section
              aria-labelledby="about-contact"
              className="bg-card flex flex-col gap-3 rounded-xl border p-6 shadow-xs"
            >
              <h2 id="about-contact" className="text-lg">
                {t('contactTitle')}
              </h2>
              <a href={`mailto:${contactEmail}`} className={linkClass}>
                <MailIcon aria-hidden="true" className="size-4" />
                {t('contactBody', { email: contactEmail })}
              </a>
            </section>
          )}
        </div>
      </Container>
    </div>
  );
}
