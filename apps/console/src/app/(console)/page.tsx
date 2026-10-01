import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { DashboardView } from '@/features/dashboard/dashboard-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleDashboard');
  return { title: t('title') };
}

export default async function DashboardPage() {
  await requireModule('dashboard');
  return <DashboardView />;
}
