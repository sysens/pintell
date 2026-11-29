import type { TenderListItem } from '@pintell/contracts';
import { useLocale, useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { funderLabel } from '@/lib/tenders/funder-name';

/**
 * The strip at the top of the hero: the newest notices running right to left,
 * "BANK / COUNTRY" then the title, each a link to the tender. The track holds
 * the list twice so it loops without a gap; the copy is hidden from assistive
 * technology and the keyboard. It stops while hovered or focused, and does not
 * move at all for readers who asked for reduced motion.
 */
export function NewsTicker({ items, label }: { items: TenderListItem[] | null; label: string }) {
  const locale = useLocale();
  const enums = useTranslations('enums');
  if (items === null || items.length === 0) {
    return null;
  }
  const entries = items.map((item) => {
    const [country] = item.countries;
    return {
      id: item.id,
      href: routes.tender(item.id, item.title),
      title: item.title,
      origin: [
        funderLabel(item, (source) => enums(`sourceShort.${source}`)),
        country === undefined ? null : upstreamLabel(locale, 'country', country),
      ]
        .filter((part) => part !== null)
        .join(' / '),
    };
  });
  return (
    <div className="label-mono flex h-9 items-center overflow-hidden border-b border-white/10 bg-black text-white/55">
      <p className="relative z-10 flex h-full shrink-0 items-center bg-black pr-4 pl-4 text-white sm:pl-8">
        {label}:
      </p>
      <div className="group min-w-0 flex-1 overflow-hidden">
        <ul className="animate-marquee flex w-max gap-12 group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]">
          {[...entries, ...entries].map((entry, index) => {
            const copy = index >= entries.length;
            return (
              <li key={`${entry.id}-${String(index)}`} aria-hidden={copy ? true : undefined}>
                <Link
                  href={entry.href}
                  tabIndex={copy ? -1 : undefined}
                  className="focus-visible:ring-ring inline-flex gap-2 rounded-sm whitespace-nowrap outline-none hover:text-white focus-visible:ring-2"
                >
                  <span className="text-white">{entry.origin}</span>
                  {entry.title}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
