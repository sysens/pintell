import type { TenderListItem } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { CountryFlag } from '@/components/tenders/country-flag';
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
 * One notice in a home list, in the public-site manner: the posting age in
 * mono capitals above the title (up to two lines, the full title in its
 * tooltip), then "bank / country / category" in mono capitals. The title link
 * covers the whole row.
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
  const category =
    detail === 'category' && item.category !== 'unknown'
      ? enums(`categoryShort.${item.category}`)
      : null;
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
  const meta = [bank, place, category].filter((part) => part !== null);
  return (
    <li className="hover:bg-accent/40 has-[a:focus-visible]:ring-ring relative flex flex-col gap-2 py-5 transition-colors duration-150 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset">
      {posted === null || item.publishedOn === null ? null : (
        <time dateTime={item.publishedOn} className="label-mono text-signal-foreground">
          {posted}
        </time>
      )}
      <Link
        href={routes.tender(item.id, item.title)}
        title={item.title}
        className="text-heading line-clamp-2 text-base leading-snug font-semibold underline-offset-4 outline-none after:absolute after:inset-0 after:content-[''] hover:underline sm:text-[1.0625rem]"
      >
        {item.title}
      </Link>
      <p className="label-mono text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-1.5">
        {country === undefined ? null : (
          <CountryFlag code={countryIso2(country)} className="h-3 w-4" />
        )}
        {meta.join(' / ')}
      </p>
    </li>
  );
}
