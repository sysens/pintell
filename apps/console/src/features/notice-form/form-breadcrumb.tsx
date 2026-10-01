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

import { noticeInspectorHref } from '@/features/content-shared/links';

/** Notices › (the notice, when editing) › this page. */
export function NoticeFormBreadcrumb({
  noticeId,
  current,
}: {
  noticeId: string | null;
  current: string;
}) {
  const t = useTranslations('consoleNoticeForm.page');
  const tNav = useTranslations('common.nav');
  return (
    <Breadcrumb aria-label={tNav('breadcrumbs')}>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href="/notices">{t('list')}</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        {noticeId === null ? null : (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={noticeInspectorHref(noticeId)} className="font-mono">
                  {noticeId}
                </Link>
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
