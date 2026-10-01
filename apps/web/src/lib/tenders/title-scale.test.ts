import { describe, expect, it } from 'vitest';

import { titleSizeClass } from './title-scale';

describe('titleSizeClass', () => {
  it('keeps the header size for a short title', () => {
    expect(titleSizeClass('Consulting services for road asset management')).toBeUndefined();
    expect(titleSizeClass('x'.repeat(90))).toBeUndefined();
  });

  it('steps down once past 90 characters and twice past 160', () => {
    expect(titleSizeClass('x'.repeat(91))).toContain('sm:text-[1.875rem]');
    expect(titleSizeClass('x'.repeat(160))).toContain('sm:text-[1.875rem]');
    expect(titleSizeClass('x'.repeat(161))).toContain('sm:text-[1.5rem]');
  });
});
