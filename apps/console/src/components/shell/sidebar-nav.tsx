'use client';

import { cn, Tooltip, TooltipContent, TooltipTrigger } from '@pintell/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { activeHref, visibleNav, type NavAccess } from '@/lib/nav/filter';
import type { NavEntry } from '@/lib/nav/registry';

/**
 * Classes shared by menu links and the sidebar's footer controls: muted text at rest, a
 * subtle filled background with foreground text for the current screen (Vercel style).
 */
export function navItemClasses(current: boolean, collapsed: boolean): string {
  return cn(
    'group/nav focus-visible:ring-ring relative flex items-center rounded-md text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-2 motion-reduce:transition-none',
    collapsed ? 'mx-auto size-9 justify-center' : 'h-8 w-full gap-2.5 px-2',
    current
      ? 'bg-accent text-foreground'
      : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground',
  );
}

function NavItem({
  entry,
  label,
  current,
  collapsed,
  onNavigate,
}: {
  entry: NavEntry;
  label: string;
  current: boolean;
  collapsed: boolean;
  onNavigate: (() => void) | undefined;
}) {
  const Icon = entry.icon;
  const link = (
    <Link
      href={entry.href}
      aria-current={current ? 'page' : undefined}
      onClick={onNavigate}
      className={navItemClasses(current, collapsed)}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          'size-4 shrink-0',
          current ? 'text-foreground' : 'text-muted-foreground group-hover/nav:text-foreground',
        )}
      />
      <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
    </Link>
  );
  if (!collapsed) {
    return link;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The console menu: sections the operator's roles open, grouped.
 * Rendered in the desktop sidebar (optionally collapsed to icons, each with a tooltip and
 * its name kept for screen readers) and in the mobile sheet; `onNavigate` lets the sheet
 * close after a choice.
 */
export function SidebarNav({
  access,
  collapsed = false,
  onNavigate,
}: {
  access: NavAccess;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('consoleLayout');
  const pathname = usePathname();
  const idPrefix = useId();
  const sections = visibleNav(access);
  const active = activeHref(pathname, sections);

  return (
    <nav
      aria-label={t('shell.navigation')}
      className={cn('flex flex-col gap-5 py-4', collapsed ? 'px-2' : 'px-3')}
    >
      {sections.map((section, index) => {
        const headingId = `${idPrefix}-${section.group}`;
        return (
          <div
            key={section.group}
            role="group"
            aria-labelledby={headingId}
            className="flex flex-col gap-0.5"
          >
            <p
              id={headingId}
              className={
                collapsed
                  ? 'sr-only'
                  : 'text-muted-foreground px-2 pb-1 text-[0.6875rem] font-medium tracking-[0.04em] uppercase'
              }
            >
              {t(`navGroup.${section.group}`)}
            </p>
            {collapsed && index > 0 ? (
              <span aria-hidden="true" className="bg-border mx-2 -mt-2 mb-2 h-px" />
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {section.entries.map((entry) => (
                <li key={entry.href}>
                  <NavItem
                    entry={entry}
                    label={t(`nav.${entry.label}`)}
                    current={entry.href === active}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
