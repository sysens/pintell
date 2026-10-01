import { sentenceRanges, splitRange, type TextRange } from './sentences.js';
import { absorbSmallGroups, type Chunk, type ChunkSizeOptions, resolveSizes } from './types.js';

/**
 * Sentence chunks for the archive (notice bodies and mirrored documents).
 *
 * Whole sentences are packed up to `chunkChars`; a chunk never splits a
 * sentence, because a passage cut mid-clause retrieves a threshold without the
 * condition attached to it. There is no overlap: the cut already falls on a
 * sentence boundary, and overlap would only make one search return the same
 * passage twice and two highlights fight over one line.
 *
 * One exception, and a change from the legacy chunker: a single sentence
 * longer than `chunkChars` is split at whitespace into exact pieces. The legacy
 * code emitted it whole, and a "sentence" can be an entire table flattened
 * without full stops — far past what an embedding model reads. The pieces are
 * still exact ranges of the text, so their highlights stay honest.
 *
 * `text` should already be in the canonical form the viewer serves; every
 * chunk satisfies `text.slice(charStart, charEnd) === chunk.text`.
 */
export function chunkSentences(text: string, options: ChunkSizeOptions = {}): Chunk[] {
  const { chunkChars, minChunkChars } = resolveSizes(options);

  const units: TextRange[] = sentenceRanges(text).flatMap((range) =>
    range.end - range.start > chunkChars ? splitRange(text, range, chunkChars) : [range],
  );

  const groups: TextRange[][] = [];
  let group: TextRange[] = [];
  for (const unit of units) {
    const first = group[0];
    if (first !== undefined && unit.end - first.start > chunkChars) {
      groups.push(group);
      group = [];
    }
    group.push(unit);
  }
  if (group.length > 0) {
    groups.push(group);
  }

  const span = (ranges: readonly TextRange[]): number => {
    const head = ranges[0];
    const tail = ranges.at(-1);
    return head === undefined || tail === undefined ? 0 : tail.end - head.start;
  };

  return absorbSmallGroups(groups, span, minChunkChars).flatMap((ranges, ordinal) => {
    const head = ranges[0];
    const tail = ranges.at(-1);
    if (head === undefined || tail === undefined) {
      return [];
    }
    const passage = text.slice(head.start, tail.end);
    return [
      {
        ordinal,
        text: passage,
        embedText: passage,
        charStart: head.start,
        charEnd: tail.end,
        page: null,
        headingPath: null,
      },
    ];
  });
}
