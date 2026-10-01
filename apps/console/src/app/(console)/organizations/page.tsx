import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OrganizationsView } from '@/features/organizations/organizations-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleOrganizations.list');
  return { title: t('title') };
}

export default async function OrganizationsPage() {
  await requireModule('organizations');
  return <OrganizationsView />;
}
