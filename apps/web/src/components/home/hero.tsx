import type { TenderFacets, TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { SearchBar } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { DEFAULT_TIME_ZONE } from '@/i18n/request';
import { withLocale } from '@/i18n/locale-path';
import { formatInstant } from '@/lib/format/dates';
import { routes } from '@/lib/routes';

import { HeroGlobe } from './globe/hero-globe';
import { HeroFigures } from './hero-figures';
import { ScopeChips } from './scope-chips';

/**
 * The landing hero, a dark stage in either theme (the `dark` class scopes the
 * dark tokens to this section): headline, one-line promise, the tender search
 * (a GET form, so it works without JavaScript), sector chips and three live
 * figures; beside it, the globe with each bank's financing arcing to the region.
 * The stage stays dark because the globe's amber and blue rim light only reads
 * against black.
 */
export async function Hero({
  locale,
  stats,
  facets,
}: {
  locale: Locale;
  stats: TenderStats | null;
  facets: TenderFacets | null;
}) {
  const t = await getTranslations('webHome.hero');
  const enums = await getTranslations('enums');
  const countries = await getTranslations('countries');
  const syncedAt = stats?.lastSyncedAt ?? null;
  const synced = syncedAt === null ? null : formatInstant(syncedAt, locale, DEFAULT_TIME_ZONE);
  const caption = (text: string): string => text.toLocaleUpperCase(locale);
  const globeLabels = {
    worldbank: caption(enums('sourceShort.worldbank')),
    adb: caption(enums('sourceShort.adb')),
    ebrd: caption(enums('sourceShort.ebrd')),
    home: caption(countries('country.uzbekistan')),
  };
  return (
    <section
      aria-labelledby="hero-title"
      className="dark bg-background text-foreground relative isolate overflow-hidden border-b"
    >
      <div aria-hidden="true" className="bg-dot-grid absolute inset-0 -z-10" />
      <Container className="grid items-center gap-8 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-6 lg:py-16">
        <div className="relative z-10 flex min-w-0 flex-col gap-6">
          {synced === null ? null : (
            <p className="bg-card text-muted-foreground inline-flex w-fit items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium shadow-xs">
              <span aria-hidden="true" className="bg-success size-2 shrink-0 rounded-full" />
              {t('live', { time: `${synced.date}, ${synced.time}` })}
            </p>
          )}
          <div className="flex flex-col gap-4">
            <h1
              id="hero-title"
              className="text-[2.375rem] leading-[1.04] tracking-[-0.04em] sm:text-[3.25rem] lg:text-[3.5rem] xl:text-[4rem]"
            >
              {t('title')}
            </h1>
            <p className="text-muted-foreground max-w-2xl text-base leading-relaxed sm:text-lg">
              {t('lead')}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <SearchBar
              action={withLocale(routes.tenders, locale)}
              label={t('searchLabel')}
              placeholder={t('searchPlaceholder')}
              submitLabel={t('searchSubmit')}
              className="max-w-2xl"
            />
            <ScopeChips stats={stats} facets={facets} locale={locale} />
          </div>
          <HeroFigures stats={stats} locale={locale} />
        </div>
        {/* Below lg the globe sits under the copy; from lg it runs off the right edge. */}
        <div className="relative mx-auto -mb-[18%] w-full max-w-[34rem] lg:mx-0 lg:mb-0 lg:w-[160%] lg:max-w-none">
          <HeroGlobe labels={globeLabels} />
        </div>
      </Container>
    </section>
  );
}
