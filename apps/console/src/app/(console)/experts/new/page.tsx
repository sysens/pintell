import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ExpertCreateView } from '@/features/expert-form/expert-form-views';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExpertForm.meta');
  return { title: t('create') };
}

export default async function NewExpertPage() {
  await requireModule('experts');
  return <ExpertCreateView />;
}
