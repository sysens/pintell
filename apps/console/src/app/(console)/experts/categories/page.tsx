import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ExpertCategoriesView } from '@/features/expert-categories/categories-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExperts.meta');
  return { title: t('categories') };
}

export default async function ExpertCategoriesPage() {
  await requireModule('experts');
  return <ExpertCategoriesView />;
}
