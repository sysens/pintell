import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ComplianceView } from '@/features/compliance/compliance-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consolePipeline.meta');
  return { title: t('compliance') };
}

export default async function CompliancePage() {
  await requireModule('compliance');
  return <ComplianceView />;
}
