import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { DocumentsView } from '@/features/documents/documents-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('documents') };
}

export default async function DocumentsPage() {
  await requireModule('documents');
  return <DocumentsView />;
}
