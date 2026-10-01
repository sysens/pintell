import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SummariesView } from '@/features/review/summaries/summaries-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('summaries') };
}

export default async function SummaryReviewPage() {
  await requireModule('review');
  return <SummariesView />;
}
