import type { TenderListItem } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { CountryFlag } from '@/components/tenders/country-flag';
import { FunderMark } from '@/components/tenders/funder-mark';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { countryIso2 } from '@/lib/tenders/country-codes';
import { funderLabel } from '@/lib/tenders/funder-name';

import { daysSince } from './home-data';

/** Beyond this many days a posting date reads better as a date than as "N days ago". */
const RELATIVE_DAYS = 30;

/** What the meta line names after the country: the funding bank (jobs) or the category (tenders). */
export type LatestRowDetail = 'source' | 'category';

/**
 * One notice in a home list: the bank's logo, the title on one line, "country
 * · bank" or "country · category" beneath and how long ago it was posted. The
 * title link covers the whole row. With the category shown, the bank is named
 * for screen readers only, since its logo is decorative.
 */
export function LatestRow({
  item,
  detail,
  today,
}: {
  item: TenderListItem;
  detail: LatestRowDetail;
  /** `YYYY-MM-DD` (UTC) the posting age is counted to. */
  today: string;
}) {
  const locale = useLocale();
  const t = useTranslations('webHome.latest');
  const relative = useTranslations('common.relativeTime');
  const enums = useTranslations('enums');
  const bank = funderLabel(item, (source) => enums(`sourceShort.${source}`));
  const [country, ...otherCountries] = item.countries;
  const place =
    country === undefined
      ? null
      : upstreamLabel(locale, 'country', country) +
        (otherCountries.length === 0 ? '' : ` +${String(otherCountries.length)}`);
  // "Unclassified" is a processing state, not a fact about the notice.
  const second =
    detail === 'source'
      ? bank
      : item.category === 'unknown'
        ? null
        : enums(`categoryShort.${item.category}`);
  const days = item.publishedOn === null ? null : daysSince(item.publishedOn, today);
  const posted =
    item.publishedOn === null || days === null
      ? null
      : days === 0
        ? t('today')
        : days === 1
          ? t('yesterday')
          : days <= RELATIVE_DAYS
            ? relative('daysAgo', { count: days })
            : formatCalendarDate(item.publishedOn, locale);
  return (
    <li className="hover:bg-accent/45 has-[a:focus-visible]:ring-ring relative flex items-center gap-3 px-4 py-3 transition-colors duration-150 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset sm:px-5">
      <FunderMark source={item.source} funderName={item.funderName} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={routes.tender(item.id, item.title)}
          title={item.title}
          className="text-heading block truncate text-sm font-semibold underline-offset-2 outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
        >
          {item.title}
        </Link>
        {place === null && second === null ? null : (
          <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
            {detail === 'category' ? <span className="sr-only">{`${bank}, `}</span> : null}
            {place === null || country === undefined ? null : (
              <>
                <CountryFlag code={countryIso2(country)} className="h-3 w-4" />
                <span className="truncate">{place}</span>
              </>
            )}
            {place === null || second === null ? null : (
              <span aria-hidden="true" className="text-muted-foreground/60">
                ·
              </span>
            )}
            {second === null ? null : <span className="shrink-0">{second}</span>}
          </p>
        )}
      </div>
      {posted === null || item.publishedOn === null ? null : (
        <time
          dateTime={item.publishedOn}
          className="text-muted-foreground shrink-0 text-xs whitespace-nowrap"
        >
          {posted}
        </time>
      )}
    </li>
  );
}
