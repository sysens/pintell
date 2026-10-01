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
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { activeHref, visibleNav, type NavAccess } from '@/lib/nav/filter';

/**
 * Where the operator is, from the menu: "Content › Review queue". On a screen below a
 * menu entry (a detail page), the entry becomes a link back to its list.
 */
export function ShellBreadcrumb({ access }: { access: NavAccess }) {
  const t = useTranslations('consoleLayout');
  const pathname = usePathname();
  const sections = visibleNav(access);
  const active = activeHref(pathname, sections);
  const section = sections.find((candidate) =>
    candidate.entries.some((entry) => entry.href === active),
  );
  const entry = section?.entries.find((candidate) => candidate.href === active);
  if (section === undefined || entry === undefined) {
    return null;
  }
  const label = t(`nav.${entry.label}`);
  const deeper = pathname !== entry.href;

  return (
    <Breadcrumb aria-label={t('shell.location')} className="min-w-0">
      <BreadcrumbList className="flex-nowrap text-[0.8125rem]">
        <BreadcrumbItem className="text-muted-foreground hidden md:inline-flex">
          {t(`navGroup.${section.group}`)}
        </BreadcrumbItem>
        <BreadcrumbSeparator className="hidden md:list-item" />
        <BreadcrumbItem className="min-w-0">
          {deeper ? (
            <BreadcrumbLink asChild className="truncate">
              <Link href={entry.href}>{label}</Link>
            </BreadcrumbLink>
          ) : (
            <BreadcrumbPage className="truncate">{label}</BreadcrumbPage>
          )}
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
