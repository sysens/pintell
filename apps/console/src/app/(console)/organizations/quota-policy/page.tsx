import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { QuotaPolicyView } from '@/features/organizations/quota-policy-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleOrganizations.quota');
  return { title: t('title') };
}

export default async function QuotaPolicyPage() {
  await requireModule('organizations');
  return <QuotaPolicyView />;
}
