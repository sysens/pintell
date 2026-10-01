import { describe, expect, it, vi } from 'vitest';

import { isActivePath } from './main-nav';

vi.mock('@/i18n/navigation', () => import('@/testing/navigation-mock'));

describe('isActivePath', () => {
  it('marks the section itself and every page below it', () => {
    expect(isActivePath('/tenders', '/tenders')).toBe(true);
    expect(isActivePath('/tenders/OP123/rural-roads', '/tenders')).toBe(true);
  });

  it('does not match a different section that shares a prefix', () => {
    expect(isActivePath('/tenders-archive', '/tenders')).toBe(false);
    expect(isActivePath('/awards', '/tenders')).toBe(false);
  });
});
