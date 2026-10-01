'use client';

import { cn, Tooltip, TooltipContent, TooltipTrigger } from '@pintell/ui';
import { ExternalLinkIcon, PanelLeftCloseIcon, PanelLeftOpenIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import type { NavAccess } from '@/lib/nav/filter';

import { ConsoleBrand } from './console-brand';
import { navItemClasses, SidebarNav } from './sidebar-nav';
import { storeSidebarCollapsed } from './sidebar-state';

function WithTooltip({
  show,
  label,
  children,
}: {
  show: boolean;
  label: string;
  children: ReactNode;
}) {
  if (!show) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The sidebar of wide screens (≥ lg), white with a hairline edge. It collapses to an
 * icon rail on request; the choice is kept in a cookie so the next page renders at the
 * same width.
 */
export function Sidebar({
  access,
  initiallyCollapsed,
  webUrl,
}: {
  access: NavAccess;
  initiallyCollapsed: boolean;
  webUrl: string | undefined;
}) {
  const t = useTranslations();
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const toggleLabel = collapsed
    ? t('consoleLayout.shell.expand')
    : t('consoleLayout.shell.collapse');
  const ToggleIcon = collapsed ? PanelLeftOpenIcon : PanelLeftCloseIcon;

  return (
    <aside
      data-collapsed={collapsed}
      className={cn(
        'bg-background sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex',
        collapsed ? 'w-[3.75rem]' : 'w-60',
      )}
    >
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b',
          collapsed ? 'justify-center' : 'px-5',
        )}
      >
        <Link
          href="/"
          className="focus-visible:ring-ring rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
        >
          <ConsoleBrand mark={collapsed} />
        </Link>
      </div>
      <div className="flex-1 [scrollbar-width:thin] overflow-x-hidden overflow-y-auto">
        <SidebarNav access={access} collapsed={collapsed} />
      </div>
      <div
        className={cn('flex shrink-0 flex-col gap-0.5 border-t py-3', collapsed ? 'px-2' : 'px-3')}
      >
        {webUrl === undefined ? null : (
          <WithTooltip show={collapsed} label={t('consoleLayout.shell.publicSite')}>
            <a
              href={webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={navItemClasses(false, collapsed)}
            >
              <ExternalLinkIcon
                aria-hidden="true"
                className="group-hover/nav:text-foreground size-4 shrink-0"
              />
              <span className={collapsed ? 'sr-only' : 'truncate'}>
                {t('consoleLayout.shell.publicSite')}
              </span>
              <span className="sr-only">{t('common.a11y.newTab')}</span>
            </a>
          </WithTooltip>
        )}
        <WithTooltip show={collapsed} label={toggleLabel}>
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => {
              setCollapsed(!collapsed);
              storeSidebarCollapsed(!collapsed);
            }}
            className={navItemClasses(false, collapsed)}
          >
            <ToggleIcon
              aria-hidden="true"
              className="group-hover/nav:text-foreground size-4 shrink-0"
            />
            <span className={collapsed ? 'sr-only' : 'truncate'}>{toggleLabel}</span>
          </button>
        </WithTooltip>
      </div>
    </aside>
  );
}
