import { describe, expect, it } from 'vitest';

import { pageWindow } from './page-window.js';

describe('pageWindow', () => {
  it('is empty without pages and a single entry for one page', () => {
    expect(pageWindow(1, 0)).toEqual([]);
    expect(pageWindow(1, 1)).toEqual([1]);
  });

  it('lists every page when they all fit in the window', () => {
    expect(pageWindow(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the last page after a gap on the first page', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 'gap', 5]);
    expect(pageWindow(1, 42)).toEqual([1, 2, 3, 'gap', 42]);
  });

  it('keeps the first page before a gap on the last page', () => {
    expect(pageWindow(42, 42)).toEqual([1, 'gap', 40, 41, 42]);
  });

  it('puts a gap on both sides of a page in the middle', () => {
    expect(pageWindow(6, 42)).toEqual([1, 'gap', 4, 5, 6, 7, 8, 'gap', 42]);
  });

  it('needs no leading gap while the window touches the first page', () => {
    expect(pageWindow(4, 42)).toEqual([1, 2, 3, 4, 5, 6, 'gap', 42]);
  });

  it('needs no trailing gap while the window touches the last page', () => {
    expect(pageWindow(39, 42)).toEqual([1, 'gap', 37, 38, 39, 40, 41, 42]);
  });

  it('collapses even a single skipped page into a gap, as the legacy list did', () => {
    expect(pageWindow(5, 42)).toEqual([1, 'gap', 3, 4, 5, 6, 7, 'gap', 42]);
  });

  it('clamps an out-of-range page into the valid range', () => {
    expect(pageWindow(99, 10)).toEqual([1, 'gap', 8, 9, 10]);
    expect(pageWindow(0, 10)).toEqual([1, 2, 3, 'gap', 10]);
  });

  it('honours a custom sibling count', () => {
    expect(pageWindow(10, 20, 1)).toEqual([1, 'gap', 9, 10, 11, 'gap', 20]);
  });
});
