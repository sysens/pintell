import { idSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { RoleDetailView } from '@/features/access/role-detail-view';
import { requireSuperAdmin } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleAccess.meta');
  return { title: t('roles') };
}

export default async function AccessRolePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) {
    notFound();
  }
  return <RoleDetailView id={parsed.data} />;
}
