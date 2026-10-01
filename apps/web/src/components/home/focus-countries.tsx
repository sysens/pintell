import type { TenderFacets } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { cn } from '@pintell/ui';
import { ArrowRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { CountryFlag } from '@/components/tenders/country-flag';
import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

import { focusCountries } from './home-data';
import { SectionHeading, sectionLinkClass } from './section-heading';

/**
 * Open tenders in the focus region by country, each with its flag; countries
 * without open tenders are shown but not linked, since the link could only
 * lead to an empty list.
 */
export async function FocusCountries({
  facets,
  locale,
}: {
  facets: TenderFacets | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome.countries');
  const countries = focusCountries(facets);
  if (countries.length === 0) {
    return null;
  }
  const open = { ...EMPTY_TENDER_QUERY, focus: false, stage: ['open' as const] };
  return (
    <section aria-labelledby="countries-heading" className="bg-subtle border-t">
      <Container className="flex flex-col gap-8 py-16 lg:py-24">
        <SectionHeading
          id="countries-heading"
          title={t('title')}
          lead={t('lead')}
          action={
            <Link href={routes.tenders} className={sectionLinkClass}>
              {t('viewAll')}
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Link>
          }
        />
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {countries.map((country) => {
            const label = upstreamLabel(locale, 'country', country.value);
            const body = (
              <>
                <CountryFlag code={country.iso2} className="h-6 w-8 rounded-[3px]" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-heading truncate text-sm font-semibold">{label}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {country.count === 0 ? t('none') : t('open', { count: country.count })}
                  </span>
                </span>
              </>
            );
            const tile = 'flex items-center gap-3 rounded-lg border p-3';
            return (
              <li key={country.value}>
                {country.count === 0 ? (
                  <div className={cn(tile, 'bg-card/60 border-dashed')}>{body}</div>
                ) : (
                  <Link
                    href={tendersHref({ ...open, country: [country.value] })}
                    className={cn(
                      tile,
                      'bg-card hover:border-foreground/40 focus-visible:ring-ring shadow-xs transition-[border-color,box-shadow] duration-150 outline-none focus-visible:ring-2',
                    )}
                  >
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
