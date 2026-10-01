import { idSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { OrganizationDetailView } from '@/features/organizations/organization-detail-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleOrganizations.list');
  return { title: t('title') };
}

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('organizations');
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) {
    notFound();
  }
  return <OrganizationDetailView id={parsed.data} />;
}
