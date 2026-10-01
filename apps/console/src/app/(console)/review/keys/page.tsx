import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RequirementKeysView } from '@/features/review/keys/keys-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleReview.meta');
  return { title: t('keys') };
}

export default async function RequirementKeysPage() {
  await requireModule('review');
  return <RequirementKeysView />;
}
