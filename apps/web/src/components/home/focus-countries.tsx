import type { TenderFacets } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { cn } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { CountryFlag } from '@/components/tenders/country-flag';
import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

import { focusCountries } from './home-data';
import { dim, SectionHeading, sectionLinkClass } from './section-heading';

/**
 * Open tenders in the focus region by country, each in a ruled cell with corner
 * ticks: flag, the name in wide capitals and the count. Countries without open
 * tenders are shown faded but not linked, since the link could only lead to an
 * empty list.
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
    <section aria-labelledby="countries-heading" className="bg-background">
      <Container className="flex flex-col gap-12 py-20 lg:py-28">
        <SectionHeading
          id="countries-heading"
          title={t.rich('title', { dim })}
          lead={t('lead')}
          action={
            <Link href={routes.tenders} className={sectionLinkClass}>
              {t('viewAll')}
            </Link>
          }
        />
        <ul className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
          {countries.map((country) => {
            const label = upstreamLabel(locale, 'country', country.value);
            const body = (
              <>
                <CountryFlag code={country.iso2} className="h-6 w-8 rounded-[2px]" />
                <span className="flex min-w-0 flex-col gap-1.5">
                  <span className="font-wide text-heading text-sm font-bold break-words uppercase">
                    {label}
                  </span>
                  <span className="label-mono text-muted-foreground tabular-nums">
                    {country.count === 0 ? t('none') : t('open', { count: country.count })}
                  </span>
                </span>
              </>
            );
            const tile =
              'corner-ticks -mr-px -mb-px flex min-h-36 flex-col justify-between gap-6 p-5';
            return (
              <li key={country.value}>
                {country.count === 0 ? (
                  <div className={cn(tile, 'opacity-60')}>{body}</div>
                ) : (
                  <Link
                    href={tendersHref({ ...open, country: [country.value] })}
                    className={cn(
                      tile,
                      'hover:bg-accent/50 focus-visible:ring-ring transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-inset',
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
