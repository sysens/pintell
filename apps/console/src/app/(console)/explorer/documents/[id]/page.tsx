import { idSchema, noticeIdSchema, projectIdSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { parseRouteId, parseSearchParam } from '@/features/content-shared/route-params';
import { ExplorerDocumentView } from '@/features/explorer/document-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('explorer') };
}

export default async function ExplorerDocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireModule('explorer');
  const id = parseRouteId(idSchema, (await params).id);
  if (id === null) {
    notFound();
  }
  const query = await searchParams;
  return (
    <ExplorerDocumentView
      id={id}
      noticeParam={parseSearchParam(noticeIdSchema, query.notice)}
      projectParam={parseSearchParam(projectIdSchema, query.project)}
    />
  );
}
