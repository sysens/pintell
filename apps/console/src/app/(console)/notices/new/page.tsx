import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { NoticeCreateView } from '@/features/notice-form/notice-form-views';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleNoticeForm.meta');
  return { title: t('create') };
}

export default async function NewNoticePage() {
  await requireModule('notices');
  return <NoticeCreateView />;
}
