import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TermsView } from '@/features/expert-terms/terms-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExperts.meta');
  return { title: t('terms') };
}

export default async function ExpertTermsPage() {
  await requireModule('experts');
  return <TermsView />;
}
