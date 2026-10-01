import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

type Props = PageProps<'/[locale]/chat/[conversationId]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { conversationId } = await params;
  const t = await getTranslations({ locale, namespace: 'webChat.meta' });
  return pageMetadata({
    locale,
    path: `${routes.chat}/${encodeURIComponent(conversationId)}`,
    title: t('title'),
    description: t('description'),
    noIndex: true,
  });
}

/** One saved thread; the layout's chat reads the id from the address. */
export default function ConversationPage() {
  return null;
}
