import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { QueuesView } from '@/features/queues/queues-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleSystem.queues');
  return { title: t('title') };
}

export default async function QueuesPage() {
  await requireModule('queues');
  return <QueuesView />;
}
