import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RadarStatusView } from '@/features/radar-status/radar-status-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('radar') };
}

export default async function RadarStatusPage() {
  await requireModule('compliance');
  return <RadarStatusView />;
}
