import type { TenderListItem } from '@pintell/contracts';
import { ChevronRightIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { ForecastBadge } from '@/components/tenders/forecast-badge';
import { StageBadge } from '@/components/tenders/stage-badge';
import { Link } from '@/i18n/navigation';
import { formatCalendarDate } from '@/lib/format/dates';
import { upstreamLabel } from '@/lib/i18n/upstream';
import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

/** At most this many sibling tenders inline; the rest are one link away. */
const SHOWN = 5;

/** The project's other tenders, newest first, and the way to all of them in the list. */
export function ProjectTenders({
  projectId,
  notices,
  total,
  currentId,
}: {
  projectId: string;
  notices: readonly TenderListItem[];
  /** How many notices the project has in all, this one included. */
  total: number;
  currentId: string;
}) {
  const locale = useLocale();
  const t = useTranslations('webTenders.project');
  const others = notices.filter((notice) => notice.id !== currentId);
  if (others.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="project-tenders" className="flex flex-col gap-2 border-t pt-4">
      <h3 id="project-tenders" className="text-heading text-sm font-semibold">
        {t('otherTenders')}
      </h3>
      <ul className="divide-y">
        {others.slice(0, SHOWN).map((notice) => (
          <li key={notice.id}>
            <Link
              href={routes.tender(notice.id, notice.title)}
              className="group hover:bg-accent/40 focus-visible:ring-ring -mx-2 flex min-h-11 items-start gap-3 rounded-md px-2 py-2.5 outline-none focus-visible:ring-2"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-heading group-hover:text-link line-clamp-2 text-sm font-medium">
                  {notice.title}
                </span>
                <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  {notice.kind === 'current' ? (
                    <StageBadge stage={notice.stage} size="sm" />
                  ) : (
                    <ForecastBadge kind={notice.kind} size="sm" />
                  )}
                  {notice.noticeType === ''
                    ? null
                    : upstreamLabel(locale, 'noticeType', notice.noticeType)}
                  {notice.publishedOn === null
                    ? null
                    : ` · ${formatCalendarDate(notice.publishedOn, locale)}`}
                </span>
              </span>
              <ChevronRightIcon
                aria-hidden="true"
                className="text-muted-foreground mt-0.5 size-4 shrink-0"
              />
            </Link>
          </li>
        ))}
      </ul>
      {total > SHOWN + 1 ? (
        <Link
          href={tendersHref({ ...EMPTY_TENDER_QUERY, focus: false, projectId })}
          className="text-link focus-visible:ring-ring inline-flex min-h-11 w-fit items-center rounded-sm text-sm font-semibold outline-none hover:underline focus-visible:ring-2 sm:min-h-0"
        >
          {t('allTenders', { count: total })}
        </Link>
      ) : null}
    </section>
  );
}
