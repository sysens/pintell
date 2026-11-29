import type { TenderFacets, TenderListItem, TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { SearchBar } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Container } from '@/components/layout/container';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { withLocale } from '@/i18n/locale-path';
import { formatInstant } from '@/lib/format/dates';
import { routes } from '@/lib/routes';

import { HeroGlobe } from './globe/hero-globe';
import { NewsTicker } from './news-ticker';
import { ScopeChips } from './scope-chips';

/** The `<glow>` part of the headline: its last line, fading from white into the electric blue. */
function glow(chunks: ReactNode): ReactNode {
  return (
    <span className="to-electric block bg-linear-to-r from-white via-[#9db3ff] bg-clip-text text-transparent">
      {chunks}
    </span>
  );
}

/**
 * The landing hero, a black stage in either theme (the `dark` class scopes the
 * dark tokens to this section): the news ticker, the last synchronisation, a
 * wide uppercase headline whose last line glows blue, the one-line promise,
 * the tender search (a GET form, so it works without JavaScript) and sector
 * chips; beside it, the globe with development-bank financing arcing to the
 * region. The stage stays black because the globe's amber and blue rim light
 * only reads against black.
 */
export async function Hero({
  locale,
  stats,
  facets,
  latest,
}: {
  locale: Locale;
  stats: TenderStats | null;
  facets: TenderFacets | null;
  /** The newest notices for the ticker, or null when they could not be loaded. */
  latest: TenderListItem[] | null;
}) {
  const t = await getTranslations('webHome.hero');
  const countries = await getTranslations('countries');
  const syncedAt = stats?.lastSyncedAt ?? null;
  const synced = syncedAt === null ? null : formatInstant(syncedAt, locale, DEFAULT_TIME_ZONE);
  const caption = (text: string): string => text.toLocaleUpperCase(locale);
  const globeLabels = { home: caption(countries('country.uzbekistan')) };
  return (
    <section
      aria-labelledby="hero-title"
      className="dark text-foreground relative isolate overflow-hidden bg-black"
    >
      <NewsTicker items={latest} label={t('tickerLabel')} />
      <Container className="grid items-center gap-8 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10 lg:pt-20 lg:pb-24">
        <div className="relative z-10 flex min-w-0 flex-col gap-7">
          {synced === null ? null : (
            <p className="label-mono text-muted-foreground inline-flex items-center gap-2">
              <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
              {t('live', { time: `${synced.date}, ${synced.time}` })}
            </p>
          )}
          <div className="flex flex-col gap-5">
            <p className="font-wide text-heading text-base font-medium uppercase sm:text-lg">
              {t('eyebrow')}
            </p>
            <h1
              id="hero-title"
              className="text-display text-heading text-[2.25rem] sm:text-[3rem] xl:text-[3.75rem] 2xl:text-[4.5rem]"
            >
              {t.rich('title', { glow })}
            </h1>
            <p className="text-muted-foreground max-w-xl text-base leading-snug sm:text-lg">
              {t('lead')}
            </p>
          </div>
          <div className="flex flex-col gap-4">
            <SearchBar
              action={withLocale(routes.tenders, locale)}
              label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              submitLabel={t('searchSubmit')}
              appearance="glass"
              className="max-w-2xl"
            />
            <ScopeChips stats={stats} facets={facets} locale={locale} />
          </div>
        </div>
        {/* Below lg the globe sits under the copy; from lg it runs off the right edge. */}
        <div className="relative mx-auto -mb-[18%] w-full max-w-[34rem] lg:mx-0 lg:mb-0 lg:w-[118%] lg:max-w-none">
          <HeroGlobe labels={globeLabels} />
        </div>
      </Container>
    </section>
  );
}
