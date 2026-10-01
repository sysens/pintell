import type { TextBlock } from '@pintell/contracts';

/** A half-open `[start, end)` range of a canonical text. */
export interface TextSpanRange {
  start: number;
  end: number;
}

export interface TextSegment {
  text: string;
  marked: boolean;
}

/** Sorted, merged, clipped to the text: overlapping quotes mark one run, not two. */
export function normaliseRanges(ranges: readonly TextSpanRange[], length: number): TextSpanRange[] {
  const sorted = ranges
    .map((range) => ({ start: Math.max(0, range.start), end: Math.min(length, range.end) }))
    .filter((range) => range.end > range.start)
    .sort((left, right) => left.start - right.start);
  const merged: TextSpanRange[] = [];
  for (const range of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/**
 * One block of the canonical text cut into plain and marked runs. Blocks and
 * marks index the same string (the server located both), so a quote that
 * straddles a paragraph break is marked in both paragraphs.
 */
export function segmentBlock(
  text: string,
  block: TextSpanRange,
  marks: readonly TextSpanRange[],
): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = block.start;
  for (const mark of marks) {
    if (mark.end <= block.start || mark.start >= block.end) {
      continue;
    }
    const from = Math.max(mark.start, block.start);
    const to = Math.min(mark.end, block.end);
    if (from > cursor) {
      segments.push({ text: text.slice(cursor, from), marked: false });
    }
    segments.push({ text: text.slice(from, to), marked: true });
    cursor = to;
  }
  if (cursor < block.end) {
    segments.push({ text: text.slice(cursor, block.end), marked: false });
  }
  return segments;
}

/** The source's own blocks, or the whole text as one paragraph when it carried no markup. */
export function blocksOf(text: string, blocks: readonly TextBlock[]): readonly TextBlock[] {
  return blocks.length > 0 ? blocks : [{ tag: 'p', start: 0, end: text.length }];
}
