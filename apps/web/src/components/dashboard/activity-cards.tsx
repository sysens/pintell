import type { SavedSearch } from '@pintell/contracts';
import { Button } from '@pintell/ui';
import { BellIcon, BookmarkIcon, UsersIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { DetailSection } from '@/components/market/detail-section';
import { Link } from '@/i18n/navigation';
import { routes } from '@/lib/routes';

/** How many saved searches the card names before "Manage saved searches". */
const LISTED_SEARCHES = 3;

function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm" className="self-start">
      <Link href={href}>{children}</Link>
    </Button>
  );
}

function Unavailable({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-sm">{children}</p>;
}

/** Saved searches: how many, the first few with their new matches, and the way to manage them. */
export function SavedSearchesCard({ searches }: { searches: readonly SavedSearch[] | null }) {
  const t = useTranslations('webDashboard.savedSearches');
  return (
    <DetailSection title={t('title')} icon={<BookmarkIcon aria-hidden="true" />}>
      {searches === null ? (
        <Unavailable>{t('unavailable')}</Unavailable>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-heading text-sm font-semibold">
            {t('count', { count: searches.length })}
          </p>
          {searches.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t('empty')}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {searches.slice(0, LISTED_SEARCHES).map((search) => (
                <li key={search.id} className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate">{search.name}</span>
                  {search.newMatches === 0 ? null : (
                    <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                      {t('newMatches', { count: search.newMatches })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <CardLink href={routes.savedSearches}>{t('viewAll')}</CardLink>
        </div>
      )}
    </DetailSection>
  );
}

/** Unread notifications as a count, with the way to the feed. */
export function NotificationsCard({ unread }: { unread: number | null }) {
  const t = useTranslations('webDashboard.notifications');
  return (
    <DetailSection title={t('title')} icon={<BellIcon aria-hidden="true" />}>
      {unread === null ? (
        <Unavailable>{t('unavailable')}</Unavailable>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-heading text-sm font-semibold">{t('unread', { count: unread })}</p>
          <CardLink href={routes.notifications}>{t('viewAll')}</CardLink>
        </div>
      )}
    </DetailSection>
  );
}

/** A company's members: how many, and the organization page where they are managed. */
export function MembersCard({ count }: { count: number | null }) {
  const t = useTranslations('webDashboard.company');
  return (
    <DetailSection title={t('membersTitle')} icon={<UsersIcon aria-hidden="true" />}>
      <div className="flex flex-col gap-3">
        {count === null ? (
          <Unavailable>{t('membersUnavailable')}</Unavailable>
        ) : (
          <p className="text-heading text-sm font-semibold">{t('members', { count })}</p>
        )}
        <CardLink href={routes.organization}>{t('membersAction')}</CardLink>
      </div>
    </DetailSection>
  );
}
