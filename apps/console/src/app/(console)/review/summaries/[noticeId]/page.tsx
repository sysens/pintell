import { noticeIdSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { parseRouteId } from '@/features/content-shared/route-params';
import { SummaryReviewView } from '@/features/review/summaries/summary-review-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('summary') };
}

export default async function SummaryPage({ params }: { params: Promise<{ noticeId: string }> }) {
  await requireModule('review');
  const noticeId = parseRouteId(noticeIdSchema, (await params).noticeId);
  if (noticeId === null) {
    notFound();
  }
  return <SummaryReviewView noticeId={noticeId} />;
}
