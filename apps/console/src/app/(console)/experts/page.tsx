import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ExpertsView } from '@/features/experts/experts-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExperts.meta');
  return { title: t('directory') };
}

export default async function ExpertsPage() {
  await requireModule('experts');
  return <ExpertsView />;
}
