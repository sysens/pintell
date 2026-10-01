'use client';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@pintell/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/** Experts › (the expert, when editing) › this page. */
export function FormBreadcrumb({
  expert,
  current,
}: {
  expert: { id: string; name: string } | null;
  current: string;
}) {
  const t = useTranslations('consoleExpertForm.page');
  const tNav = useTranslations('common.nav');
  return (
    <Breadcrumb aria-label={tNav('breadcrumbs')}>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/experts">{t('directory')}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        {expert === null ? null : (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={`/experts/${encodeURIComponent(expert.id)}`}>{expert.name}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        )}
        <BreadcrumbItem>
          <BreadcrumbPage>{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
