import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UsersView } from '@/features/access/users-view';
import { requireSuperAdmin } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleAccess.meta');
  return { title: t('users') };
}

export default async function AccessUsersPage() {
  await requireSuperAdmin();
  return <UsersView />;
}
