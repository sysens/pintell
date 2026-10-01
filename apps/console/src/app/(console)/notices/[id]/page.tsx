import { noticeIdSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { parseRouteId } from '@/features/content-shared/route-params';
import { NoticeDetailView } from '@/features/notices/notice-detail-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('notices') };
}

export default async function NoticePage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('notices');
  const id = parseRouteId(noticeIdSchema, (await params).id);
  if (id === null) {
    notFound();
  }
  return <NoticeDetailView id={id} />;
}
