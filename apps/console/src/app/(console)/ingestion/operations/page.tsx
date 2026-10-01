import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OperationsView } from '@/features/ingestion/operations-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleIngestion.operations');
  return { title: t('title') };
}

export default async function OperationsPage() {
  await requireModule('ingestion');
  return <OperationsView />;
}
