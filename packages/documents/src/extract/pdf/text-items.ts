import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';

import { stripNul } from '../text-cap.js';

/** pdfjs's own item and style types, taken from the API that returns them. */
type TextContent = Awaited<ReturnType<PDFPageProxy['getTextContent']>>;
export type PdfTextItem = TextContent['items'][number];
export type PdfTextStyles = TextContent['styles'];

/** An affine matrix `[a, b, c, d, e, f]`, as PDF and pdfjs write them. */
export type Matrix = readonly [number, number, number, number, number, number];

/**
 * The part of a pdfjs text item this package reads, checked at runtime.
 *
 * pdfjs types `transform` as `any[]` and the item stream mixes text runs with
 * marked-content markers, so nothing is trusted structurally: each field used
 * is verified here, once, and everything downstream works with this shape.
 */
export interface TextRun {
  readonly text: string;
  /** Text space → PDF user space; `[4], [5]` is the baseline origin. */
  readonly transform: Matrix;
  /** Advance width and font height, in user-space units. */
  readonly width: number;
  readonly height: number;
  readonly fontName: string;
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

/** Exactly six finite numbers, or `null`. */
export function toMatrix(values: readonly number[]): Matrix | null {
  if (values.length !== 6 || !values.every(isFiniteNumber)) {
    return null;
  }
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = values;
  return [a, b, c, d, e, f];
}

/**
 * A positioned text run, or `null` for marked-content markers, whitespace-only
 * runs and anything malformed. NULs go here, before a run becomes a span: the
 * spans are stored row by row, and PostgreSQL refuses a text value with 0x00.
 */
export function readTextRun(item: PdfTextItem): TextRun | null {
  if (!('str' in item) || typeof item.str !== 'string') {
    return null;
  }
  const text = stripNul(item.str);
  if (text.trim() === '') {
    return null;
  }
  if (!Array.isArray(item.transform)) {
    return null;
  }
  const transform = toMatrix(
    item.transform.map((value) => (typeof value === 'number' ? value : Number.NaN)),
  );
  if (transform === null || !Number.isFinite(item.width) || !Number.isFinite(item.height)) {
    return null;
  }
  return {
    text,
    transform,
    width: Math.max(0, item.width),
    height: Math.max(0, item.height),
    fontName: typeof item.fontName === 'string' ? item.fontName : '',
  };
}

/** Where pdfminer puts a glyph box: from `descent` below the baseline, one font size tall. */
const DEFAULT_DESCENT = -0.2;

/**
 * The font's descent as a fraction of the font size (negative), from the
 * text-content styles. pdfjs reports 0 when a font carries no metrics; the
 * same fallback pdfjs's text layer uses (ascent 0.8) applies then.
 */
export function descentOf(styles: PdfTextStyles, fontName: string): number {
  const style = styles[fontName];
  if (style === undefined) {
    return DEFAULT_DESCENT;
  }
  const { descent } = style;
  return Number.isFinite(descent) && descent < 0 && descent > -1 ? descent : DEFAULT_DESCENT;
}
