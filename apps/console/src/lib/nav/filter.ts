import type { ConsoleModule } from '@pintell/contracts';

import {
  MODULE_MENU_ORDER,
  MODULE_NAV,
  NAV_GROUPS,
  SUPER_ADMIN_NAV,
  type ModuleNav,
  type NavEntry,
  type NavGroupId,
} from './registry';

/** What menu filtering needs to know about the signed-in operator. */
export interface NavAccess {
  readonly modules: readonly ConsoleModule[];
  readonly isSuperAdmin: boolean;
}

export interface NavSection {
  readonly group: NavGroupId;
  readonly entries: readonly NavEntry[];
}

export interface NavSource {
  readonly modules: Readonly<Record<ConsoleModule, ModuleNav>>;
  readonly order: readonly ConsoleModule[];
  readonly superAdminEntries: readonly NavEntry[];
}

const DEFAULT_SOURCE: NavSource = {
  modules: MODULE_NAV,
  order: MODULE_MENU_ORDER,
  superAdminEntries: SUPER_ADMIN_NAV,
};

export function canOpenModule(access: NavAccess, module: ConsoleModule): boolean {
  return access.isSuperAdmin || access.modules.includes(module);
}

/**
 * The menu this operator sees: the entries of granted modules grouped in menu order,
 * super-admin screens for super-admins, and no empty groups.
 */
export function visibleNav(access: NavAccess, source: NavSource = DEFAULT_SOURCE): NavSection[] {
  const byGroup = new Map<NavGroupId, NavEntry[]>();
  const add = (group: NavGroupId, entries: readonly NavEntry[]) => {
    if (entries.length > 0) {
      byGroup.set(group, [...(byGroup.get(group) ?? []), ...entries]);
    }
  };
  for (const consoleModule of source.order) {
    if (canOpenModule(access, consoleModule)) {
      const nav = source.modules[consoleModule];
      add(nav.group, nav.entries);
    }
  }
  if (access.isSuperAdmin) {
    add('platform', source.superAdminEntries);
  }
  return NAV_GROUPS.flatMap((group) => {
    const entries = byGroup.get(group);
    return entries === undefined ? [] : [{ group, entries }];
  });
}

/** The first screen this operator can open, or null when there is none. */
export function firstNavHref(access: NavAccess, source: NavSource = DEFAULT_SOURCE): string | null {
  return visibleNav(access, source)[0]?.entries[0]?.href ?? null;
}

function matches(pathname: string, entry: NavEntry): boolean {
  if (entry.exact === true || entry.href === '/') {
    return pathname === entry.href;
  }
  return pathname === entry.href || pathname.startsWith(`${entry.href}/`);
}

/** The entry to highlight for a path: the longest matching href, so nested screens win. */
export function activeHref(pathname: string, sections: readonly NavSection[]): string | null {
  let best: string | null = null;
  for (const section of sections) {
    for (const entry of section.entries) {
      if (matches(pathname, entry) && (best === null || entry.href.length > best.length)) {
        best = entry.href;
      }
    }
  }
  return best;
}
