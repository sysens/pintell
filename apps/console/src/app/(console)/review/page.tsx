import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RequirementsView } from '@/features/review/requirements/requirements-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('requirements') };
}

export default async function RequirementsAuditPage() {
  await requireModule('review');
  return <RequirementsView />;
}
