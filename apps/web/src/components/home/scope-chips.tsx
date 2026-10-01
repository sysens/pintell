import type { TenderFacets, TenderStats } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { getTranslations } from 'next-intl/server';

import { Link } from '@/i18n/navigation';
import { formatNumber } from '@/lib/format/numbers';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

/** At most this many chips, so the row stays a shortcut and never a wall of badges. */
const MAX_CHIPS = 6;
/** Phones show fewer, so the search and the live figures stay close together. */
const MAX_CHIPS_NARROW = 4;

interface Chip {
  key: string;
  href: string;
  label: string;
  count: number;
}

const chipClass =
  'bg-card text-foreground hover:border-foreground/40 hover:text-heading focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-[0.8125rem] font-medium shadow-xs transition-colors duration-150 outline-none focus-visible:ring-2 sm:min-h-9';

/**
 * Shortcuts under the hero search: the focus-region feed, then open tenders by
 * sector and consulting focus, each with its live count. Values without open
 * tenders are left out rather than shown as zero.
 */
export async function ScopeChips({
  stats,
  facets,
  locale,
}: {
  stats: TenderStats | null;
  facets: TenderFacets | null;
  locale: Locale;
}) {
  const t = await getTranslations('webHome.hero');
  const enums = await getTranslations('enums');
  const open = { ...EMPTY_TENDER_QUERY, focus: false, stage: ['open' as const] };
  const chips: Chip[] = [];
  if (stats !== null && stats.focus.total > 0) {
    chips.push({
      key: 'focus',
      href: routes.tenders,
      label: t('focusScope'),
      count: stats.focus.total,
    });
  }
  for (const bucket of facets?.categories ?? []) {
    if (bucket.value !== 'unknown' && bucket.count > 0) {
      chips.push({
        key: `category-${bucket.value}`,
        href: tendersHref({ ...open, category: [bucket.value] }),
        label: enums(`category.${bucket.value}`),
        count: bucket.count,
      });
    }
  }
  for (const bucket of facets?.subcategories ?? []) {
    if (bucket.value !== 'other' && bucket.count > 0) {
      chips.push({
        key: `subcategory-${bucket.value}`,
        href: tendersHref({ ...open, category: ['consulting'], subcategory: [bucket.value] }),
        label: enums(`subcategory.${bucket.value}`),
        count: bucket.count,
      });
    }
  }
  if (chips.length === 0) {
    return null;
  }
  return (
    <nav aria-label={t('scopesLabel')}>
      <ul className="flex flex-wrap gap-2">
        {chips.slice(0, MAX_CHIPS).map((chip, index) => (
          <li
            key={chip.key}
            className={index < MAX_CHIPS_NARROW ? undefined : 'hidden sm:list-item'}
          >
            <Link href={chip.href} className={chipClass}>
              {chip.label}
              <span className="text-muted-foreground text-xs font-semibold tabular-nums">
                {formatNumber(chip.count, locale)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
