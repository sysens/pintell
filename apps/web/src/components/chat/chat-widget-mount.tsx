import type { Locale } from '@pintell/i18n';

import { ClientMessages } from '@/components/member/client-messages';
import { getViewerAccess } from '@/lib/auth/require-member';

import { ChatWidgetLazy } from './chat-widget-lazy';

/**
 * The floating chat, for admitted members only (legacy: a confirmed account).
 * The archive answers nobody else, so for a visitor, a pending organization
 * or the sign-in pages it would be a composer whose every question comes back
 * refused — and neither its code nor its messages are sent to them.
 */
export async function ChatWidgetMount({ locale }: { locale: Locale }) {
  const access = await getViewerAccess(locale);
  if (access.kind !== 'member') {
    return null;
  }
  return (
    <ClientMessages locale={locale} namespaces={['webChat', 'enums']}>
      <ChatWidgetLazy />
    </ClientMessages>
  );
}
