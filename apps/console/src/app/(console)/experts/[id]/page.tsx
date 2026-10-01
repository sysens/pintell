import { idSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ExpertProfileView } from '@/features/experts/expert-profile-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExperts.meta');
  return { title: t('profile') };
}

export default async function ExpertPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('experts');
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) {
    notFound();
  }
  return <ExpertProfileView id={parsed.data} />;
}
