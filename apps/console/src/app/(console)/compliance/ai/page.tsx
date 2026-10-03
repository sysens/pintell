import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AiUsageView } from '@/features/ai-usage/ai-usage-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('aiUsage') };
}

export default async function AiUsagePage() {
  await requireModule('compliance');
  return <AiUsageView />;
}
