import type { Notification } from '@pintell/contracts';

import { routes } from '@/lib/routes';
import { EMPTY_TENDER_QUERY, tendersHref } from '@/lib/tenders/filters';

/** Where a notification leads, or null when there is nothing to open. */
export function notificationHref(notification: Notification): string | null {
  switch (notification.kind) {
    case 'saved_search_match':
      // Exactly the tenders that matched, in the archive view so the feed hides
      // none of them; the saved searches when the payload lists none.
      return notification.data.noticeIds.length === 0
        ? routes.savedSearches
        : tendersHref({
            ...EMPTY_TENDER_QUERY,
            focus: false,
            noticeId: notification.data.noticeIds,
          });
    case 'deadline_reminder':
      return routes.tenderById(notification.data.noticeId);
    case 'radar_signal':
      return `${routes.tenderById(notification.data.noticeId)}#radar`;
    case 'document_ready':
    case 'document_failed':
      return routes.tenderTool(notification.data.noticeId, 'compliance');
    case 'organization_confirmed':
      return routes.tenders;
    case 'organization_rejected':
      return null;
    case 'quota_warning':
      return routes.organization;
    case 'profile_freshness':
      return routes.profile;
  }
}
