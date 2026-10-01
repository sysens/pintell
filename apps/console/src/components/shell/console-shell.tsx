import { cn } from '@pintell/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { publicEnv } from '@/env';
import { ConsoleAccessProvider } from '@/lib/access/context';
import type { ConsoleAccess } from '@/lib/access/access';

import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';

/**
 * Page headers inside the console: full content width (not the public site's centred
 * container) so titles line up with the tables under them, and a product-sized title
 * (28px) instead of the marketing one.
 */
const PAGE_HEADER_FIT = [
  '[&_[data-slot=page-header]>div]:mx-0 [&_[data-slot=page-header]>div]:max-w-none',
  '[&_[data-slot=page-header]_h1]:text-2xl sm:[&_[data-slot=page-header]_h1]:text-[1.75rem]',
  '[&_[data-slot=page-header]_h1]:font-semibold [&_[data-slot=page-header]_h1]:tracking-[-0.025em]',
];

/**
 * The console frame: the sidebar on wide screens (a sheet on narrow ones), the white top
 * bar and the page on the canvas. The operator's access is provided to client components
 * below.
 */
export function ConsoleShell({
  access,
  sidebarCollapsed,
  children,
}: {
  access: ConsoleAccess;
  sidebarCollapsed: boolean;
  children: ReactNode;
}) {
  const t = useTranslations();
  const navAccess = { modules: access.modules, isSuperAdmin: access.isSuperAdmin };
  return (
    <ConsoleAccessProvider access={access}>
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t('common.a11y.skipToContent')}
      </a>
      <div className="bg-canvas flex min-h-dvh">
        <Sidebar
          access={navAccess}
          initiallyCollapsed={sidebarCollapsed}
          webUrl={publicEnv.webUrl}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar access={navAccess} environment={publicEnv.appEnv} />
          <main
            id="main"
            tabIndex={-1}
            className={cn(
              'mx-auto w-full max-w-[100rem] flex-1 px-4 pt-6 pb-12 outline-none sm:px-6 lg:px-8',
              PAGE_HEADER_FIT,
            )}
          >
            {children}
          </main>
        </div>
      </div>
    </ConsoleAccessProvider>
  );
}
