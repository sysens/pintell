import { describe, expect, it } from 'vitest';

import { cn } from './cn.js';

describe('cn', () => {
  it('joins conditional class names and skips falsy values', () => {
    expect(cn('px-2', false, undefined, null, '', { 'font-bold': true, italic: false })).toBe(
      'px-2 font-bold',
    );
  });

  it('lets the later of two conflicting utilities win', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    expect(cn('bg-primary text-primary-foreground', 'bg-destructive')).toBe(
      'text-primary-foreground bg-destructive',
    );
  });

  it('treats theme colour tokens as colours, not as font sizes', () => {
    expect(cn('text-sm', 'text-heading')).toBe('text-sm text-heading');
    expect(cn('text-heading', 'text-link')).toBe('text-link');
  });

  it('knows the custom card shadow and page container', () => {
    expect(cn('shadow-card', 'shadow-none')).toBe('shadow-none');
    expect(cn('max-w-page', 'max-w-sm')).toBe('max-w-sm');
  });

  it('keeps variant-prefixed utilities separate from the base ones', () => {
    expect(cn('rounded-md sm:rounded-none', 'rounded-lg')).toBe('sm:rounded-none rounded-lg');
  });
});
