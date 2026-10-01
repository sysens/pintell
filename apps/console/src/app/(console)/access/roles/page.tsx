import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RolesView } from '@/features/access/roles-view';
import { requireSuperAdmin } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleAccess.meta');
  return { title: t('roles') };
}

export default async function AccessRolesPage() {
  await requireSuperAdmin();
  return <RolesView />;
}
