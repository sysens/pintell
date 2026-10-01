import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { NoticesView } from '@/features/notices/notices-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('notices') };
}

export default async function NoticesPage() {
  await requireModule('notices');
  return <NoticesView />;
}
