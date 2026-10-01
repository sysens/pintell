import { noticeIdSchema } from '@pintell/contracts';

import { routes } from '@/lib/routes';

/**
 * The tender a page is about (`/tenders/<id>` and every page below it), or
 * null for the rest of the site, where the widget asks the whole archive.
 * Read from the locale-free path because the widget sits in the root layout,
 * with no props from the page. A notice id's only character that encoding
 * changes is `:`, so no other escape can belong to a valid id.
 */
export function tenderOfPath(pathname: string): string | null {
  const [section, segment] = pathname.split('/').filter((part) => part !== '');
  if (section !== 'tenders' || segment === undefined) {
    return null;
  }
  const parsed = noticeIdSchema.safeParse(segment.replaceAll(/%3a/giu, ':'));
  return parsed.success ? parsed.data : null;
}

/** The chat's own pages, where a floating copy of the chat would be a second control for the same thing. */
export function isChatPath(pathname: string): boolean {
  return pathname === routes.chat || pathname.startsWith(`${routes.chat}/`);
}

/** Where "open in full view" continues the widget's thread, or starts one with the same scope. */
export function fullChatHref(conversationId: string | null, noticeId: string | null): string {
  if (conversationId !== null) {
    return `${routes.chat}/${encodeURIComponent(conversationId)}`;
  }
  return noticeId === null
    ? routes.chat
    : `${routes.chat}?${new URLSearchParams({ notice: noticeId }).toString()}`;
}
