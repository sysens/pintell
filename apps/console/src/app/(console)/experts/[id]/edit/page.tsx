import { idSchema } from '@pintell/contracts';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { ExpertEditView } from '@/features/expert-form/expert-form-views';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleExpertForm.meta');
  return { title: t('edit') };
}

export default async function EditExpertPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModule('experts');
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) {
    notFound();
  }
  return <ExpertEditView id={parsed.data} />;
}
