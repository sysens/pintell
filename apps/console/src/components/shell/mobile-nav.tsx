'use client';

import { Button, Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@pintell/ui';
import { MenuIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import type { NavAccess } from '@/lib/nav/filter';

import { ConsoleBrand } from './console-brand';
import { LocaleSwitcher } from './locale-switcher';
import { SidebarNav } from './sidebar-nav';
import { ThemeSwitcher } from './theme-switcher';

/**
 * The menu below `lg`: the sidebar's menu in a sheet from the left. On phones the top
 * bar has no room for language and theme, so they sit at the foot of this sheet.
 */
export function MobileNav({ access }: { access: NavAccess }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-ms-1.5 lg:hidden"
          aria-label={t('consoleLayout.shell.openNavigation')}
        >
          <MenuIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        closeLabel={t('common.a11y.closeMenu')}
        className="w-72 gap-0 p-0 [&>[data-slot=sheet-close]]:top-2.5"
      >
        <SheetHeader className="h-14 justify-center px-5 py-0">
          <SheetTitle asChild>
            <div>
              <ConsoleBrand />
            </div>
          </SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto">
          <SidebarNav
            access={access}
            onNavigate={() => {
              setOpen(false);
            }}
          />
        </div>
        <div className="flex items-center gap-2 border-t px-5 py-3 sm:hidden">
          <LocaleSwitcher />
          <ThemeSwitcher />
        </div>
      </SheetContent>
    </Sheet>
  );
}
