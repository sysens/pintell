import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuditView } from '@/features/audit/audit-view';
import { requireModule } from '@/lib/access/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('consoleAudit.meta');
  return { title: t('title') };
}

export default async function AuditPage() {
  await requireModule('audit');
  return <AuditView />;
}
