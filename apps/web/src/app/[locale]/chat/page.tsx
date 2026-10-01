import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { resolveLocale } from '@/i18n/params';
import { routes } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo/metadata';

export async function generateMetadata({ params }: PageProps<'/[locale]/chat'>): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'webChat.meta' });
  return pageMetadata({
    locale,
    path: routes.chat,
    title: t('title'),
    description: t('description'),
    noIndex: true,
  });
}

/** The chat renders from the layout; a new thread has no content of its own. */
export default function ChatPage() {
  return null;
}
