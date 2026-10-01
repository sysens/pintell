import type { AccountType, RecommendationItem } from '@pintell/contracts';
import type { Locale } from '@pintell/i18n';
import { Button } from '@pintell/ui';
import { SparklesIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DetailSection } from '@/components/market/detail-section';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';

/** One recommendation: the title as the link, where, until when, and the match out of 100. */
function RecommendationLine({ item, locale }: { item: RecommendationItem; locale: Locale }) {
  const t = useTranslations('webDashboard.recommendations');
  const [country] = item.countries;
  const facts = [
    country === undefined ? null : upstreamLabel(locale, 'country', country),
    item.deadline === null
      ? null
      : t('deadline', { date: formatCalendarDate(item.deadline.date, locale) }),
  ].filter((fact) => fact !== null);
  return (
    <li className="hover:bg-accent/45 has-[a:focus-visible]:ring-ring relative flex items-start gap-3 px-4 py-3 transition-colors duration-150 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-inset sm:px-5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          href={routes.tender(item.id, item.title)}
          title={item.title}
          className="text-heading line-clamp-2 text-sm font-semibold underline-offset-2 outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
        >
          {item.title}
        </Link>
        {facts.length === 0 ? null : (
          <p className="text-muted-foreground text-xs">{facts.join(' · ')}</p>
        )}
      </div>
      <span className="text-foreground shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums">
        <span aria-hidden="true">{item.matchScore}</span>
        <span className="sr-only">{t('score', { score: item.matchScore })}</span>
      </span>
    </li>
  );
}

/**
 * The best-matching open tenders: for a company every open tender, for an
 * expert the assignments that select an individual consultant.
 */
export function RecommendationsCard({
  accountType,
  items,
  locale,
}: {
  accountType: AccountType;
  items: readonly RecommendationItem[] | null;
  locale: Locale;
}) {
  const t = useTranslations('webDashboard');
  const viewAll = (
    <Button asChild variant="ghost" size="sm">
      <Link
        href={
          accountType === 'expert'
            ? `${routes.recommendations}?audience=individual`
            : routes.recommendations
        }
      >
        {t('recommendations.viewAll')}
      </Link>
    </Button>
  );
  return (
    <DetailSection
      title={t(`${accountType}.recommendationsTitle`)}
      icon={<SparklesIcon aria-hidden="true" />}
      action={viewAll}
      flush={items !== null && items.length > 0}
    >
      {items === null ? (
        <p className="text-muted-foreground text-sm">{t('recommendations.unavailable')}</p>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t(`${accountType}.recommendationsEmpty`)}</p>
      ) : (
        <ol className="divide-y">
          {items.map((item) => (
            <RecommendationLine key={item.id} item={item} locale={locale} />
          ))}
        </ol>
      )}
    </DetailSection>
  );
}
