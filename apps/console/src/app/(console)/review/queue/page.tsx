import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ReviewQueueView } from '@/features/review/queue/review-queue-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('queue') };
}

export default async function ReviewQueuePage() {
  await requireModule('review');
  return <ReviewQueueView />;
}
