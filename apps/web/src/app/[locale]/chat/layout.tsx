import { ChatShellLazy } from '@/components/chat/chat-shell-lazy';
import { ClientMessages } from '@/components/member/client-messages';
import { resolveLocale } from '@/i18n/params';
import { requireMember } from '@/lib/auth/require-member';
import { routes } from '@/lib/routes';

/**
 * The chat is one client app across `/chat` and `/chat/<id>`: the layout
 * mounts it once, so switching threads (and the address a new thread gets
 * when its first answer arrives) never remounts the rail or a live stream.
 * The pages below only carry metadata.
 */
export default async function ChatLayout({ params, children }: LayoutProps<'/[locale]/chat'>) {
  const locale = await resolveLocale(params);
  await requireMember(routes.chat, locale);
  return (
    <ClientMessages locale={locale} namespaces={['webChat', 'enums']}>
      <ChatShellLazy />
      {children}
    </ClientMessages>
  );
}
