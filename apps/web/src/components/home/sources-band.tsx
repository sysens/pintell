import type { TenderFacets, TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

import { dim, SectionHeading, sectionLinkClass } from './section-heading';

/** Banks named in a cell of their own; the rest of the connected sources share the last cell. */
const NAMED = 4;

const cellClass =
  'corner-ticks -mr-px -mb-px flex min-h-44 flex-col justify-between gap-6 p-6 outline-none';

/**
 * Where the notices come from, bank by bank: the banks with the most open
 * tenders, each in a ruled cell with corner ticks (its short name in wide
 * capitals, its full name and the open count, linking to that bank's open
 * tenders), then one cell for the remaining connected sources, which links to
 * the data-sources page with their licences. The non-affiliation notice sits
 * here, with the claim it qualifies.
 */
export async function SourcesBand({
  stats,
  facets,
  locale,
}: {
  stats: TenderStats | null;
  facets: TenderFacets | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome.sources');
  const enums = await getTranslations('enums');
  const banks = (facets?.sources ?? [])
    .filter((bucket) => bucket.value !== 'other' && bucket.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, NAMED);
  if (banks.length === 0) {
    return null;
  }
  const more = Math.max(0, (stats?.sources.length ?? 0) - banks.length);
  const open = { ...EMPTY_TENDER_QUERY, focus: false, stage: ['open' as const] };
  return (
    <section aria-labelledby="sources-heading" className="bg-background">
      <Container className="flex flex-col gap-12 py-20 lg:py-28">
        <SectionHeading
          id="sources-heading"
          title={t.rich('title', { dim })}
          lead={t('lead')}
          action={
            <Link href={routes.dataSources} className={sectionLinkClass}>
              {t('details')}
            </Link>
          }
        />
        <ul className="grid grid-cols-2 lg:grid-cols-5">
          {banks.map((bank) => (
            <li key={bank.value} className="flex">
              <Link
                href={tendersHref({ ...open, source: [bank.value] })}
                className={`${cellClass} hover:bg-accent/50 focus-visible:ring-ring w-full transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset`}
              >
                <span className="flex flex-col gap-2">
                  <span className="text-display text-heading text-xl">
                    {enums(`sourceShort.${bank.value}`)}
                  </span>
                  <span className="text-muted-foreground text-xs leading-snug">
                    {enums(`source.${bank.value}`)}
                  </span>
                </span>
                <span className="label-mono text-heading tabular-nums">
                  {t('open', { count: formatNumber(bank.count, locale) })}
                </span>
              </Link>
            </li>
          ))}
          {more === 0 ? null : (
            <li className="col-span-2 flex lg:col-span-1">
              <Link
                href={routes.dataSources}
                className={`${cellClass} hover:bg-accent/50 focus-visible:ring-ring w-full transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset`}
              >
                <span className="text-display text-heading text-xl">
                  {t('more', { count: more })}
                </span>
                <span className="label-mono text-muted-foreground">{t('moreBody')}</span>
              </Link>
            </li>
          )}
        </ul>
        <p className="text-muted-foreground max-w-3xl text-xs leading-relaxed">{t('disclaimer')}</p>
      </Container>
    </section>
  );
}
