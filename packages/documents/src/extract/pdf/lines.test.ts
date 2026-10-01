import { describe, expect, it } from 'vitest';

import { groupLines, placeRun, type PlacedRun } from './lines.js';
import { descentOf, readTextRun, toMatrix, type Matrix, type PdfTextItem } from './text-items.js';

/** pdf.js's viewport for an unrotated 612×792 page at scale 1: flip y about the top. */
const PORTRAIT: Matrix = [1, 0, 0, -1, 0, 792];

function item(str: string, x: number, y: number, width: number, size = 10): PdfTextItem {
  return {
    str,
    dir: 'ltr',
    transform: [size, 0, 0, size, x, y],
    width,
    height: size,
    fontName: 'F1',
    hasEOL: false,
  };
}

function placed(text: string, x0: number, baseline: number, width: number, height = 10): PlacedRun {
  return {
    text,
    x0,
    x1: x0 + width,
    top: baseline - 0.8 * height,
    bottom: baseline + 0.2 * height,
    baseline,
    height,
  };
}

describe('readTextRun', () => {
  it('reads a positioned run', () => {
    expect(readTextRun(item('Turnover', 72, 700, 40))).toMatchObject({
      text: 'Turnover',
      transform: [10, 0, 0, 10, 72, 700],
      width: 40,
    });
  });

  it('drops marked-content markers, blank runs and malformed matrices', () => {
    expect(readTextRun({ type: 'beginMarkedContent', id: 'x' })).toBeNull();
    expect(readTextRun(item('   ', 72, 700, 5))).toBeNull();
    expect(
      readTextRun({ ...item('x', 0, 0, 1), transform: [1, 0, 0, 1, Number.NaN, 0] }),
    ).toBeNull();
    expect(readTextRun({ ...item('x', 0, 0, 1), transform: [1, 0, 0] })).toBeNull();
  });

  it('strips NULs, which PostgreSQL refuses in a stored span, and drops a run of only NULs', () => {
    expect(readTextRun(item('Turn\u0000over', 72, 700, 40))?.text).toBe('Turnover');
    expect(readTextRun(item('\u0000\u0000', 72, 700, 5))).toBeNull();
  });

  it('accepts only six finite numbers as a matrix', () => {
    expect(toMatrix([1, 0, 0, 1, 0, 0])).toEqual([1, 0, 0, 1, 0, 0]);
    expect(toMatrix([1, 0, 0, 1, 0, Number.POSITIVE_INFINITY])).toBeNull();
  });
});

describe('descentOf', () => {
  it('uses the font descent and falls back to pdfminer’s shape without one', () => {
    const styles = {
      F1: { ascent: 0.9, descent: -0.25, vertical: false, fontFamily: 'sans-serif' },
    };
    expect(descentOf(styles, 'F1')).toBe(-0.25);
    expect(descentOf(styles, 'F9')).toBe(-0.2);
    expect(
      descentOf({ F1: { ascent: 0, descent: 0, vertical: false, fontFamily: 'serif' } }, 'F1'),
    ).toBe(-0.2);
  });
});

describe('placeRun', () => {
  it('converts to a top-left origin with the glyph box around the baseline', () => {
    const run = readTextRun(item('Turnover', 72, 700, 40));
    expect(run).not.toBeNull();
    if (run === null) {
      return;
    }
    const box = placeRun(run, -0.2, PORTRAIT);
    expect(box.x0).toBeCloseTo(72);
    expect(box.x1).toBeCloseTo(112);
    expect(box.baseline).toBeCloseTo(92);
    expect(box.top).toBeCloseTo(84);
    expect(box.bottom).toBeCloseTo(94);
  });

  it('handles a page rotated by 90 degrees', () => {
    // pdf.js viewport for a 300×400 page with /Rotate 90.
    const rotated: Matrix = [0, 1, 1, 0, 0, 0];
    const run = readTextRun(item('Annex', 50, 350, 30));
    if (run === null) {
      throw new Error('run expected');
    }
    const box = placeRun(run, -0.2, rotated);
    expect(box.x1 - box.x0).toBeCloseTo(10);
    expect(box.bottom - box.top).toBeCloseTo(30);
  });
});

describe('groupLines', () => {
  it('merges runs within the baseline tolerance and orders them left to right', () => {
    const lines = groupLines([
      placed('Requirement', 300, 134, 60),
      placed('Criterion', 72, 134.5, 45),
      placed('Turnover', 72, 148, 40),
    ]);
    expect(lines.map((line) => line.text)).toEqual(['Criterion Requirement', 'Turnover']);
    expect(lines[0]).toMatchObject({ x0: 72, x1: 360 });
  });

  it('separates baselines further apart than the tolerance', () => {
    const lines = groupLines([placed('a line', 72, 100, 30), placed('next line', 72, 104, 40)]);
    expect(lines).toHaveLength(2);
  });

  it('joins adjacent runs without inventing spaces and spaces distant ones', () => {
    const lines = groupLines([
      placed('Turn', 72, 100, 20),
      placed('over', 92, 100, 20),
      placed('USD', 150, 100, 20),
    ]);
    expect(lines[0]?.text).toBe('Turnover USD');
  });

  it('collapses whitespace inside a line', () => {
    expect(
      groupLines([placed('shall  be', 72, 100, 50), placed(' at least ', 122, 100, 40)])[0]?.text,
    ).toBe('shall be at least');
  });

  it('returns nothing for an empty page', () => {
    expect(groupLines([])).toEqual([]);
  });
});
