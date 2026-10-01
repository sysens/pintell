import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SearchIndexView } from '@/features/search-index/search-index-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('index') };
}

export default async function SearchIndexPage() {
  await requireModule('index');
  return <SearchIndexView />;
}
