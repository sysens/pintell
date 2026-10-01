'use client';

import type { AccountType } from '@pintell/contracts';
import {
  BrandLogo,
  Button,
  cn,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@pintell/ui';
import { MenuIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Link, usePathname } from '@/i18n/navigation';
import { useActiveAccountType } from '@/lib/auth/use-account-type';

import { isActivePath, type NavItem } from './main-nav';

export interface MobileNavProps {
  items: readonly NavItem[];
  /**
   * The signed-in member's own pages, listed under their own heading, per
   * account type (an expert has no organization page).
   */
  workspace?: { title: string; items: Readonly<Record<AccountType, readonly NavItem[]>> };
  labels: { open: string; close: string; title: string; description: string };
  /** Sign-in and registration for visitors, rendered by the server. */
  actions?: ReactNode;
  /** Language and theme controls for small screens, rendered by the server. */
  footer?: ReactNode;
}

function NavList({
  items,
  label,
  onNavigate,
}: {
  items: readonly NavItem[];
  label: string;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                onClick={onNavigate}
                className={cn(
                  'focus-visible:ring-ring relative flex min-h-11 items-center rounded-md px-3 text-[0.9375rem] transition-colors duration-150 outline-none before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full focus-visible:ring-2',
                  active
                    ? 'bg-accent text-heading before:bg-primary font-semibold'
                    : 'text-foreground hover:bg-accent font-medium',
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The main navigation, and a member's own pages, in a side sheet below the
 * desktop breakpoint. The sheet remembers the page it was opened on, so any
 * navigation from inside it (including the server-rendered actions) closes it.
 */
export function MobileNav({ items, workspace, labels, actions, footer }: MobileNavProps) {
  const pathname = usePathname();
  const accountType = useActiveAccountType();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const close = (): void => {
    setOpenedOn(null);
  };
  return (
    <Sheet
      open={openedOn === pathname}
      onOpenChange={(next) => {
        setOpenedOn(next ? pathname : null);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={labels.open} className="size-11 xl:hidden">
          <MenuIcon aria-hidden="true" className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        closeLabel={labels.close}
        className="w-[min(20rem,88vw)] gap-0 p-0 sm:max-w-xs"
      >
        <SheetHeader className="h-16 flex-row items-center">
          <SheetTitle className="sr-only">{labels.title}</SheetTitle>
          <BrandLogo aria-hidden="true" />
          <SheetDescription className="sr-only">{labels.description}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
          <NavList items={items} label={labels.title} onNavigate={close} />
          {workspace === undefined ? null : (
            <div className="flex flex-col gap-1.5">
              <p className="text-muted-foreground px-3 text-xs font-semibold tracking-[0.04em] uppercase">
                {workspace.title}
              </p>
              <NavList
                items={workspace.items[accountType]}
                label={workspace.title}
                onNavigate={close}
              />
            </div>
          )}
          {actions === undefined ? null : <div className="flex flex-col gap-2 px-1">{actions}</div>}
        </div>
        {footer === undefined ? null : <div className="border-t px-4 py-3">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}
