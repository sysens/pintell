import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SyncRunsView } from '@/features/ingestion/sync-runs-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleIngestion.syncRuns');
  return { title: t('title') };
}

export default async function SyncRunsPage() {
  await requireModule('ingestion');
  return <SyncRunsView />;
}
