'use client';

import { cn } from '@pintell/ui';

import { Link, usePathname } from '@/i18n/navigation';

export interface NavItem {
  href: string;
  label: string;
}

/** True when `pathname` is the item's page or one below it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Horizontal primary navigation. The current section carries a primary rule on
 * the header's bottom edge and `aria-current`, so it is marked for sight and
 * for screen readers, never by colour alone.
 */
export function MainNav({
  items,
  label,
  className,
}: {
  items: readonly NavItem[];
  label: string;
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex items-center">
        {items.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-ring relative inline-flex h-16 items-center px-3 text-sm whitespace-nowrap transition-colors duration-150 outline-none after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors after:duration-150 focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-inset',
                  active
                    ? 'text-heading after:bg-primary font-semibold'
                    : 'text-foreground hover:text-heading hover:after:bg-border-strong font-medium',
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
