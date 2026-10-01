import { MIN_USEFUL_CHARS, type PlainExtraction } from './types.js';

export interface CappedText {
  readonly text: string;
  readonly truncated: boolean;
}

/**
 * NUL bytes are removed before anything else, and this is not tidying:
 * PostgreSQL refuses a text value containing 0x00 outright. In the legacy
 * system one PDF parsed to text with embedded NULs and took a batch of 120
 * documents down — the per-document guard caught the error, then saved the
 * same instance again to record the failure, and raised outside the try.
 */
export function stripNul(text: string): string {
  return text.includes('\u0000') ? text.replaceAll('\u0000', '') : text;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

/** Cuts at `maxChars` without splitting a surrogate pair (which would store U+FFFD). */
function cut(text: string, maxChars: number): CappedText {
  if (text.length <= maxChars) {
    return { text, truncated: false };
  }
  const end = isHighSurrogate(text.charCodeAt(maxChars - 1)) ? maxChars - 1 : maxChars;
  return { text: text.slice(0, end), truncated: true };
}

/** Strips NULs, trims, and caps a finished text. */
export function finaliseText(raw: string, maxChars: number): CappedText {
  return cut(stripNul(raw).trim(), maxChars);
}

/**
 * Accumulates text piece by piece and stops accepting once past the cap, so a
 * 2,000-page document is not assembled in full only to be thrown away.
 */
export class TextCollector {
  readonly #maxChars: number;
  readonly #parts: string[] = [];
  #length = 0;

  constructor(maxChars: number) {
    if (!Number.isInteger(maxChars) || maxChars < 1) {
      throw new RangeError('maxChars must be a positive integer');
    }
    this.#maxChars = maxChars;
  }

  /** Past the cap: further `add` calls are ignored. */
  get full(): boolean {
    return this.#length > this.#maxChars;
  }

  add(piece: string): void {
    if (this.full) {
      return;
    }
    const clean = stripNul(piece);
    this.#parts.push(clean);
    this.#length += clean.length;
  }

  finish(): CappedText {
    const { text, truncated } = cut(this.#parts.join('').trim(), this.#maxChars);
    return { text, truncated: truncated || this.full };
  }
}

/** A finished non-PDF extraction. Any text at all counts as a text layer (legacy). */
export function plainExtraction(
  format: PlainExtraction['format'],
  raw: string,
  maxChars: number,
): PlainExtraction {
  const { text, truncated } = finaliseText(raw, maxChars);
  return { format, text, pageCount: null, hasTextLayer: text.length > 0, truncated };
}

/** PDFs need `MIN_USEFUL_CHARS`: a clean parse that yields almost nothing is a scan. */
export function hasUsefulText(text: string): boolean {
  return text.length >= MIN_USEFUL_CHARS;
}
