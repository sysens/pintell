import { CONSOLE_MODULES, type ConsoleModule } from '@pintell/contracts';
import { ActivityIcon } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { activeHref, firstNavHref, visibleNav, type NavSource } from './filter';
import { MODULE_MENU_ORDER, MODULE_NAV, NAV_GROUPS } from './registry';

const operator = (modules: readonly ConsoleModule[]) => ({ modules, isSuperAdmin: false });
const superAdmin = { modules: [], isSuperAdmin: true };

function hrefs(sections: ReturnType<typeof visibleNav>): string[] {
  return sections.flatMap((section) => section.entries.map((entry) => entry.href));
}

describe('nav registry', () => {
  it('orders every console module exactly once', () => {
    expect([...MODULE_MENU_ORDER].sort()).toEqual([...CONSOLE_MODULES].sort());
  });

  it('files every module under a known group', () => {
    for (const consoleModule of CONSOLE_MODULES) {
      expect(NAV_GROUPS).toContain(MODULE_NAV[consoleModule].group);
    }
  });
});

describe('visibleNav', () => {
  it('shows only the screens of granted modules, grouped in menu order', () => {
    const sections = visibleNav(operator(['queues', 'organizations']));
    expect(sections.map((section) => section.group)).toEqual(['vendors', 'pipeline']);
    expect(hrefs(sections)).toEqual(['/organizations', '/organizations/quota-policy', '/queues']);
  });

  it('shows nothing to an operator without modules', () => {
    expect(visibleNav(operator([]))).toEqual([]);
    expect(firstNavHref(operator([]))).toBeNull();
  });

  it('gives every module at least one screen', () => {
    for (const consoleModule of CONSOLE_MODULES) {
      expect(MODULE_NAV[consoleModule].entries.length, consoleModule).toBeGreaterThan(0);
    }
  });

  it('files each granted module under its own group', () => {
    const sections = visibleNav(operator(['experts', 'notices', 'audit']));
    expect(sections.map((section) => section.group)).toEqual(['vendors', 'content', 'platform']);
    expect(hrefs(sections)).toEqual([
      '/experts',
      '/experts/categories',
      '/experts/terms',
      '/notices',
      '/audit',
    ]);
  });

  it('opens every module to a super-admin, starting with the dashboard', () => {
    const sections = visibleNav(superAdmin);
    expect(sections.map((section) => section.group)).toEqual([
      'overview',
      'vendors',
      'pipeline',
      'content',
      'platform',
    ]);
    expect(hrefs(sections)).toContain('/system');
    expect(hrefs(sections).slice(-2)).toEqual(['/access/roles', '/access/users']);
    expect(firstNavHref(superAdmin)).toBe('/');
  });

  it('keeps access management away from operators holding every module', () => {
    const all = hrefs(visibleNav(operator([...CONSOLE_MODULES])));
    expect(all).not.toContain('/access/roles');
    expect(all).not.toContain('/access/users');
  });

  it('adds super-admin-only screens for super-admins alone', () => {
    const entry = { label: 'queues', href: '/access/roles', icon: ActivityIcon } as const;
    const source: NavSource = {
      modules: MODULE_NAV,
      order: MODULE_MENU_ORDER,
      superAdminEntries: [entry],
    };
    expect(hrefs(visibleNav(superAdmin, source))).toContain('/access/roles');
    expect(hrefs(visibleNav(operator([...CONSOLE_MODULES]), source))).not.toContain(
      '/access/roles',
    );
  });
});

describe('activeHref', () => {
  const sections = visibleNav(superAdmin);

  it('matches the dashboard only on its exact path', () => {
    expect(activeHref('/', sections)).toBe('/');
    expect(activeHref('/unknown', sections)).toBeNull();
  });

  it('prefers the most specific screen', () => {
    expect(activeHref('/organizations/org_123', sections)).toBe('/organizations');
    expect(activeHref('/organizations/quota-policy', sections)).toBe('/organizations/quota-policy');
    expect(activeHref('/ingestion/backfill', sections)).toBe('/ingestion/backfill');
    expect(activeHref('/ingestion', sections)).toBe('/ingestion');
    expect(activeHref('/experts/0190c1b2/edit', sections)).toBe('/experts');
    expect(activeHref('/experts/categories', sections)).toBe('/experts/categories');
    expect(activeHref('/review/queue', sections)).toBe('/review/queue');
    expect(activeHref('/explorer/notices/OP00312345', sections)).toBe('/explorer');
  });

  it('does not treat a shared prefix as nesting', () => {
    expect(activeHref('/queues-archive', sections)).toBeNull();
  });
});
