import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BackfillView } from '@/features/ingestion/backfill-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleIngestion.backfill');
  return { title: t('title') };
}

export default async function BackfillPage() {
  await requireModule('ingestion');
  return <BackfillView />;
}
