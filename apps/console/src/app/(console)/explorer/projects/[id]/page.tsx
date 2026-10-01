import { projectIdSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { parseRouteId } from '@/features/content-shared/route-params';
import { ProjectView } from '@/features/explorer/project-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('explorer') };
}

export default async function ExplorerProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('explorer');
  const id = parseRouteId(projectIdSchema, (await params).id);
  if (id === null) {
    notFound();
  }
  return <ProjectView id={id} />;
}
