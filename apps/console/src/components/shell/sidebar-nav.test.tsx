import { getMessages } from '@pintell/i18n';
import { TooltipProvider } from '@pintell/ui';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { NavAccess } from '@/lib/nav/filter';

import { ShellBreadcrumb } from './shell-breadcrumb';
import { SidebarNav } from './sidebar-nav';

vi.mock('next/navigation', () => ({
  usePathname: () => '/organizations/org_acme',
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const OPERATOR: NavAccess = {
  modules: ['dashboard', 'organizations', 'audit'],
  isSuperAdmin: false,
};

function renderWithIntl(node: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en" messages={getMessages('en')}>
      <TooltipProvider>{node}</TooltipProvider>
    </NextIntlClientProvider>,
  );
}

describe('SidebarNav', () => {
  it('groups the granted sections and marks the one the page belongs to', () => {
    renderWithIntl(<SidebarNav access={OPERATOR} />);
    const nav = screen.getByRole('navigation', { name: 'Console sections' });
    const vendors = within(nav).getByRole('group', { name: 'Vendors' });
    const current = within(vendors).getByRole('link', { name: 'Organizations' });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe(
      null,
    );
    expect(within(nav).queryByRole('link', { name: 'Experts' })).toBeNull();
    expect(within(nav).queryByRole('link', { name: 'Console roles' })).toBeNull();
  });

  it('keeps every name for screen readers when collapsed to icons', () => {
    renderWithIntl(<SidebarNav access={OPERATOR} collapsed />);
    const nav = screen.getByRole('navigation', { name: 'Console sections' });
    expect(within(nav).getByRole('group', { name: 'Platform' })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Audit log' })).toBeTruthy();
    expect(
      within(nav).getByRole('link', { name: 'Organizations' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('adds the super-admin screens for super-admins', () => {
    renderWithIntl(<SidebarNav access={{ modules: [], isSuperAdmin: true }} />);
    expect(screen.getByRole('link', { name: 'Console roles' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Experts' })).toBeTruthy();
  });
});

describe('ShellBreadcrumb', () => {
  it('names the group and links a detail page back to its list', () => {
    renderWithIntl(<ShellBreadcrumb access={OPERATOR} />);
    const trail = screen.getByRole('navigation', { name: 'You are here' });
    expect(within(trail).getByText('Vendors')).toBeTruthy();
    expect(within(trail).getByRole('link', { name: 'Organizations' }).getAttribute('href')).toBe(
      '/organizations',
    );
  });
});
