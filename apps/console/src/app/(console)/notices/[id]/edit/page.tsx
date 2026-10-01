import { noticeIdSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { parseRouteId } from '@/features/content-shared/route-params';
import { NoticeEditView } from '@/features/notice-form/notice-form-views';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleNoticeForm.meta');
  return { title: t('edit') };
}

export default async function EditNoticePage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('notices');
  const id = parseRouteId(noticeIdSchema, (await params).id);
  if (id === null) {
    notFound();
  }
  return <NoticeEditView id={id} />;
}
