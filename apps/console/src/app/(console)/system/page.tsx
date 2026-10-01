import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SystemView } from '@/features/system/system-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleSystem.system');
  return { title: t('title') };
}

export default async function SystemPage() {
  await requireModule('system');
  return <SystemView />;
}
