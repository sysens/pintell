/**
 * `table` and `code` are never split; `text` is prose and may be packed with
 * its neighbours. A heading is a `text` block with `level > 0`.
 */
export type BlockKind = 'text' | 'table' | 'code';

/** One structural unit of a document, with the headings above it. */
export interface Block {
  readonly text: string;
  readonly kind: BlockKind;
  /**
   * Headings above the block, outermost first. May hold empty entries: a
   * document whose first heading is an `<h2>` has no level 1, and the path is
   * padded so its depth stays honest and a later `<h1>` still resets it.
   */
  readonly headingPath: readonly string[];
  /** The block's own heading level when it is a heading; 0 for body content. */
  readonly level: number;
}

/**
 * Breadcrumb separator written into embedded text. A character no borrower's
 * document uses, so a reader can see where the path ends and the passage begins.
 */
export const PATH_SEPARATOR = ' › ';

export function block(text: string, kind: BlockKind, path: readonly string[], level = 0): Block {
  return { text, kind, headingPath: [...path], level };
}

/** The path as printed. Padding levels are not printed. */
export function breadcrumb(path: readonly string[]): string {
  return path.filter((part) => part !== '').join(PATH_SEPARATOR);
}

/**
 * Moves the breadcrumb to `level`, replacing what was at or below it. Levels
 * skip in real documents (`#` then `###`), so the path is padded with empty
 * entries rather than indexed.
 */
export function descend(path: string[], level: number, title: string): void {
  path.splice(level - 1);
  while (path.length < level - 1) {
    path.push('');
  }
  path.push(title);
}

/**
 * The document as one string, blocks in order, separated by blank lines.
 *
 * This is the text the structural chunks are measured against and the text
 * the viewer must serve beside them — built from the same block list the
 * chunks come from, so a highlight is never drawn from one parse over a page
 * rendered from another.
 */
export function renderBlocks(blocks: readonly Block[]): string {
  return blocks
    .filter((entry) => entry.text.trim() !== '')
    .map((entry) => entry.text)
    .join('\n\n');
}
