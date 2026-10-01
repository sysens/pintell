import { describe, expect, it } from 'vitest';

import { WORKSPACE_PAGES, workspaceLabel, workspacePagesFor } from './workspace';

describe('workspace pages per account type', () => {
  it('opens every menu on the dashboard', () => {
    expect(WORKSPACE_PAGES[0]).toEqual({ key: 'dashboard', href: '/dashboard' });
  });

  it('gives a company the organization page and an expert none', () => {
    expect(workspacePagesFor('company').map((page) => page.key)).toContain('organization');
    expect(workspacePagesFor('expert').map((page) => page.key)).toEqual([
      'dashboard',
      'recommendations',
      'savedSearches',
      'notifications',
      'profile',
    ]);
  });

  it('calls the profile an expert profile for an expert', () => {
    expect(workspaceLabel('profile', 'expert')).toBe('expertProfile');
    expect(workspaceLabel('profile', 'company')).toBe('profile');
    expect(workspaceLabel('dashboard', 'expert')).toBe('dashboard');
  });
});
