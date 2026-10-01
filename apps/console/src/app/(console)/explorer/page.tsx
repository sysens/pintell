import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ProjectsView } from '@/features/explorer/projects-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('explorer') };
}

export default async function ExplorerPage() {
  await requireModule('explorer');
  return <ProjectsView />;
}
