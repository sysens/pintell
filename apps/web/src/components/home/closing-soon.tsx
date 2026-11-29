import type { TenderListItem } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { cn } from '@pintell/ui';
import { getTranslations } from 'next-intl/server';

import { Container } from '@/components/layout/container';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';
import { funderLabel } from '@/lib/tenders/funder-name';

import { dim, SectionHeading, sectionLinkClass } from './section-heading';

const HOUR_MS = 3_600_000;
/** Under this many hours the countdown is shown in hours and minutes, in the signal orange. */
const URGENT_HOURS = 48;

interface Countdown {
  value: string;
  urgent: boolean;
}

/**
 * Time left until `at`, as of `now`: `27:42` (hours and minutes) inside 48
 * hours, `≈27:42` when the deadline's zone is only approximate, otherwise whole
 * days. Null once the deadline has passed.
 */
export function closingCountdown(
  at: string,
  exact: boolean,
  now: number,
  days: (count: number) => string,
): Countdown | null {
  const left = Date.parse(at) - now;
  if (!Number.isFinite(left) || left <= 0) {
    return null;
  }
  const hours = Math.floor(left / HOUR_MS);
  if (hours >= URGENT_HOURS) {
    return { value: days(Math.floor(hours / 24)), urgent: false };
  }
  const minutes = Math.floor((left % HOUR_MS) / 60_000);
  const clock = `${String(hours)}:${String(minutes).padStart(2, '0')}`;
  return { value: exact ? clock : `≈${clock}`, urgent: true };
}

/**
 * The open tenders whose deadlines come soonest, as a ruled list under a
 * heavy rule: the time left set large (orange inside 48 hours), the title,
 * "bank / country" and the category in mono capitals, and a pill that only
 * looks like a button: the title link covers the whole row. Ends with a link
 * to every open tender, soonest deadline first.
 */
export async function ClosingSoon({
  items,
  locale,
  now,
}: {
  /** Open tenders, soonest deadline first; null when the list could not be loaded. */
  items: TenderListItem[] | null;
  locale: Locale;
  /** The instant the countdowns are measured from. */
  now: number;
}) {
  const t = await getTranslations('webHome.closing');
  const enums = await getTranslations('enums');
  const rows = (items ?? []).flatMap((item) => {
    if (item.deadline === null) {
      return [];
    }
    const countdown = closingCountdown(
      item.deadline.at,
      item.deadline.precision === 'exact',
      now,
      (count) => t('days', { count }),
    );
    return countdown === null ? [] : [{ item, deadline: item.deadline, countdown }];
  });
  const allHref = tendersHref({
    ...EMPTY_TENDER_QUERY,
    focus: false,
    stage: ['open'],
    sort: 'deadline',
  });
  return (
    <section aria-labelledby="closing-heading" className="bg-background">
      <Container className="flex flex-col gap-12 pb-20 lg:pb-28">
        <SectionHeading id="closing-heading" title={t.rich('title', { dim })} lead={t('lead')} />
        {rows.length === 0 ? (
          <p className="text-muted-foreground border-heading border-t py-12 text-center text-sm">
            {items === null ? t('unavailable') : t('empty')}
          </p>
        ) : (
          <ol className="border-heading border-t">
            {rows.map(({ item, deadline, countdown }) => {
              const [country] = item.countries;
              const origin = [
                funderLabel(item, (source) => enums(`sourceShort.${source}`)),
                country === undefined ? null : upstreamLabel(locale, 'country', country),
              ]
                .filter((part) => part !== null)
                .join(' / ');
              return (
                <li
                  key={item.id}
                  className="hover:bg-accent/40 has-[a:focus-visible]:ring-ring relative grid gap-3 border-b py-6 transition-colors duration-150 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-x-8 lg:grid-cols-[13rem_minmax(0,1fr)_16rem_auto] lg:items-center"
                >
                  <p
                    className={cn(
                      'text-display text-[2.5rem] leading-none tabular-nums sm:text-[2.75rem]',
                      countdown.urgent ? 'text-signal' : 'text-heading',
                    )}
                  >
                    {countdown.value}
                    <span className="label-mono text-muted-foreground mt-2 block normal-case">
                      {countdown.urgent
                        ? t('hoursLeft')
                        : formatCalendarDate(deadline.date, locale)}
                    </span>
                  </p>
                  <Link
                    href={routes.tender(item.id, item.title)}
                    className="text-heading text-lg leading-snug font-semibold underline-offset-4 outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="label-mono text-muted-foreground sm:col-start-2 lg:col-start-auto">
                    {origin}
                    {item.category === 'unknown' ? null : (
                      <span className="block">{enums(`categoryShort.${item.category}`)}</span>
                    )}
                  </p>
                  <span
                    aria-hidden="true"
                    className={cn(sectionLinkClass, 'hidden justify-self-end lg:inline-flex')}
                  >
                    {t('view')}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <div className="flex justify-center">
          <Link
            href={allHref}
            className="label-mono bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-ring inline-flex min-h-11 items-center rounded-full px-7 transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            {t('viewAll')}
          </Link>
        </div>
      </Container>
    </section>
  );
}
