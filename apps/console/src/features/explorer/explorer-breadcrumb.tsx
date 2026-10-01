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
import { Fragment } from 'react';

import { buildExplorerTrail, type ExplorerCrumb, type ExplorerLocation } from './breadcrumbs';

/** The explorer trail; `documentName` names the document crumb (its file) instead of its id. */
export function ExplorerBreadcrumb({
  location,
  documentName,
}: {
  location: ExplorerLocation;
  documentName?: string;
}) {
  const t = useTranslations('consolePipeline.explorer.breadcrumb');
  const label = (crumb: ExplorerCrumb): string => {
    const id = crumb.id ?? '';
    switch (crumb.level) {
      case 'projects':
        return t('projects');
      case 'project':
        return t('project', { id });
      case 'notice':
        return t('notice', { id });
      case 'document':
        return documentName ?? t('document', { id });
    }
  };
  return (
    <Breadcrumb aria-label={t('label')}>
      <BreadcrumbList>
        {buildExplorerTrail(location).map((crumb, index) => (
          <Fragment key={crumb.level}>
            {index > 0 ? <BreadcrumbSeparator /> : null}
            <BreadcrumbItem className="max-w-80 min-w-0">
              {crumb.href === null ? (
                <BreadcrumbPage className="truncate">{label(crumb)}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild className="truncate">
                  <Link href={crumb.href}>{label(crumb)}</Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
