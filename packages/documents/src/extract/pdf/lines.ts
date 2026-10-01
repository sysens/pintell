import type { Matrix, TextRun } from './text-items.js';

/**
 * Baseline tolerance for two runs to share a line: pdfplumber's default
 * `y_tolerance` (3 pt), so lines split where the legacy span index split them
 * and stored quotes keep landing on the same rectangles.
 */
export const LINE_TOLERANCE = 3;
/** A gap wider than this fraction of the font height between two runs is a word space. */
const SPACE_GAP_RATIO = 0.15;

/** A run placed on the page in viewport coordinates (top-left origin). */
export interface PlacedRun {
  readonly text: string;
  readonly x0: number;
  readonly top: number;
  readonly x1: number;
  readonly bottom: number;
  readonly baseline: number;
  readonly height: number;
}

export interface PageLine {
  readonly text: string;
  readonly x0: number;
  readonly top: number;
  readonly x1: number;
  readonly bottom: number;
}

function apply(matrix: Matrix, x: number, y: number): readonly [number, number] {
  const [a, b, c, d, e, f] = matrix;
  return [a * x + c * y + e, b * x + d * y + f];
}

function unit(
  x: number,
  y: number,
  fallback: readonly [number, number],
): readonly [number, number] {
  const length = Math.hypot(x, y);
  return length > 0 ? [x / length, y / length] : fallback;
}

/**
 * Places one run on the page.
 *
 * The glyph box follows pdfminer (what pdfplumber measured for the legacy
 * index): it starts `descent` below the baseline and is one font size tall.
 * The four corners are mapped through the page viewport — which applies the
 * crop box offset, the page rotation and the flip to a top-left origin — and
 * the box is their axis-aligned hull, so rotated pages land correctly on the
 * canvas the viewer renders.
 */
export function placeRun(run: TextRun, descent: number, viewport: Matrix): PlacedRun {
  const [a, b, c, d, e, f] = run.transform;
  const [ux, uy] = unit(a, b, [1, 0]);
  const [vx, vy] = unit(c, d, [0, 1]);
  const height = run.height > 0 ? run.height : Math.hypot(c, d);
  const low = descent * height;
  const high = (1 + descent) * height;

  const corners = [
    [0, low],
    [run.width, low],
    [0, high],
    [run.width, high],
  ].map(([along = 0, across = 0]) =>
    apply(viewport, e + ux * along + vx * across, f + uy * along + vy * across),
  );
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const [, baseline] = apply(viewport, e, f);
  return {
    text: run.text,
    x0: Math.min(...xs),
    top: Math.min(...ys),
    x1: Math.max(...xs),
    bottom: Math.max(...ys),
    baseline,
    height,
  };
}

function joinRuns(runs: readonly PlacedRun[]): string {
  let text = '';
  let previous: PlacedRun | undefined;
  for (const run of runs) {
    if (previous !== undefined) {
      const gap = run.x0 - previous.x1;
      const spaced = /\s$/.test(text) || /^\s/.test(run.text);
      if (!spaced && gap > SPACE_GAP_RATIO * Math.min(run.height, previous.height)) {
        text += ' ';
      }
    }
    text += run.text;
    previous = run;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Groups placed runs into lines, top to bottom.
 *
 * Runs are sorted by baseline and chained into one line while each baseline is
 * within `LINE_TOLERANCE` of the previous one (pdfplumber's clustering), then
 * ordered left to right. Like pdfplumber's lines, a line spans the full page
 * width: two columns sharing a baseline become one line.
 */
export function groupLines(
  runs: readonly PlacedRun[],
  tolerance: number = LINE_TOLERANCE,
): PageLine[] {
  const sorted = [...runs].sort(
    (left, right) => left.baseline - right.baseline || left.x0 - right.x0,
  );
  const clusters: PlacedRun[][] = [];
  let current: PlacedRun[] = [];
  let lastBaseline = Number.NEGATIVE_INFINITY;
  for (const run of sorted) {
    if (current.length > 0 && run.baseline - lastBaseline > tolerance) {
      clusters.push(current);
      current = [];
    }
    current.push(run);
    lastBaseline = run.baseline;
  }
  if (current.length > 0) {
    clusters.push(current);
  }

  return clusters.map((cluster) => {
    const ordered = cluster.sort((left, right) => left.x0 - right.x0);
    return {
      text: joinRuns(ordered),
      x0: Math.min(...ordered.map((run) => run.x0)),
      top: Math.min(...ordered.map((run) => run.top)),
      x1: Math.max(...ordered.map((run) => run.x1)),
      bottom: Math.max(...ordered.map((run) => run.bottom)),
    };
  });
}
