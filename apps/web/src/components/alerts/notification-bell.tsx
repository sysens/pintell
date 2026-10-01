'use client';

import { cn } from '@pintell/ui';
import { BellIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { isRefusal, useUnreadCount } from '@/lib/alerts/queries';
import { useVisibilityPolling } from '@/lib/alerts/visibility-polling';
import { routes } from '@/lib/routes';

const POLL_MS = 60_000;

/**
 * The header bell with the unread count, polled every minute while the tab
 * is visible. For a signed-in user whose organization is not confirmed yet the
 * API refuses; the bell then disappears rather than showing an error in the header.
 */
export function NotificationBell() {
  const t = useTranslations('webAlerts.bell');
  const unread = useUnreadCount();
  const refused = isRefusal(unread.error);
  useVisibilityPolling(
    () => {
      void unread.refetch();
    },
    POLL_MS,
    !refused,
  );
  if (refused) {
    return null;
  }
  const count = unread.data ?? 0;
  return (
    <Link
      href={routes.notifications}
      aria-label={count > 0 ? t('unread', { count }) : t('label')}
      className="hover:bg-muted focus-visible:ring-ring relative inline-flex size-9 items-center justify-center rounded-md outline-none focus-visible:ring-2"
    >
      <BellIcon aria-hidden="true" className="size-5" />
      {count > 0 ? (
        <span
          aria-hidden="true"
          className={cn(
            'bg-primary text-primary-foreground ring-background absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold tabular-nums ring-2',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
}
