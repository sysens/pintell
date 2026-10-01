import type { DocumentKind } from '@pintell/contracts';

import { canonical, canonicalPlain } from '../../text/canonical.js';
import { foldWithOffsets, originalRange, type FoldedText } from '../../text/fold.js';
import { splitHtmlBlocks, type BlockTag } from '../../text/html.js';
import { quoteNeedle } from '../../text/quote.js';
import { orderDocuments } from '../pipeline/layers.js';

/**
 * Which text opens beside the criteria, and where each quote sits in it.
 *
 * The source is chosen by the evidence, not by preference: every candidate is
 * scored by how many of the shown quotes it actually contains, and the one
 * that evidences the most rows wins. A tie goes to a real document, and to a
 * PDF before anything else — a Terms of Reference normally restates the
 * notice's qualification list word for word, so the two tie at every
 * criterion (measured on OP00460178: 11 of 11 both ways), and the vendor
 * asking "where does it say that" wants the borrower's page. The notice body
 * still wins when it evidences strictly more, the common case in a corpus
 * where most notices link nothing readable.
 */

export type SourceKind = 'notice_body' | 'document';

export interface SourceInput {
  readonly kind: SourceKind;
  /** Null for the notice body. */
  readonly documentId: string | null;
  readonly isPdf: boolean;
  /** The notice body's markup, or a document's extracted text. */
  readonly text: string;
  /** Markup whose paragraph structure the pane should keep. */
  readonly html: boolean;
}

export interface SourceBlock {
  readonly tag: BlockTag;
  readonly start: number;
  readonly end: number;
}

/** A quote's extent in one block: `[block index, start, end]`, offsets within the block. */
export type RangeHit = readonly [block: number, start: number, end: number];

/** How many documents are considered, for the same reason L3 caps what it reads. */
export const MAX_SOURCE_CANDIDATES = 4;

function plainBlocks(flat: string): SourceBlock[] {
  // Extracted document text is not split into guessed paragraphs: parsers do
  // not preserve them reliably, and a guessed break is one the source lacks.
  return flat === '' ? [] : [{ tag: 'p', start: 0, end: flat.length }];
}

/**
 * Where each paragraph sits inside the canonical text. Blocks are *located*
 * in the string the quotes were copied from, never rebuilt into a second one:
 * two legacy attempts at rebuilding drifted by a few characters over a
 * 5 000-character notice and silently lost every multi-paragraph highlight.
 * A piece that cannot be found is skipped; it can never misplace one.
 */
function locateBlocks(raw: string, flat: string): SourceBlock[] {
  const blocks: SourceBlock[] = [];
  let cursor = 0;
  for (const piece of splitHtmlBlocks(raw)) {
    const text = canonicalPlain(piece.text);
    const at = text === '' ? -1 : flat.indexOf(text, cursor);
    if (at >= 0) {
      blocks.push({ tag: piece.tag, start: at, end: at + text.length });
      cursor = at + text.length;
    }
  }
  return blocks.length > 0 ? blocks : plainBlocks(flat);
}

/** One candidate source, canonicalised once. */
export class SourceCandidate {
  /** The canonical text every offset indexes into. */
  readonly text: string;
  readonly blocks: readonly SourceBlock[];
  private readonly folded: FoldedText;

  constructor(readonly input: SourceInput) {
    this.text = canonical(input.text);
    this.blocks = input.html ? locateBlocks(input.text, this.text) : plainBlocks(this.text);
    this.folded = foldWithOffsets(this.text);
  }

  blockTexts(): { readonly tag: BlockTag; readonly text: string }[] {
    return this.blocks.map((block) => ({
      tag: block.tag,
      text: this.text.slice(block.start, block.end),
    }));
  }

  /** Every block the quote covers. Exact arithmetic: quote and blocks share one ruler. */
  find(quote: string | null | undefined): RangeHit[] {
    const needle = quoteNeedle(quote);
    const at = needle === '' ? -1 : this.folded.folded.indexOf(needle);
    if (at < 0) {
      return [];
    }
    const [start, end] = originalRange(this.folded, at, at + needle.length);
    const hits: RangeHit[] = [];
    this.blocks.forEach((block, index) => {
      if (block.start < end && block.end > start) {
        hits.push([
          index,
          Math.max(start - block.start, 0),
          Math.min(end, block.end) - block.start,
        ]);
      }
    });
    return hits;
  }

  score(quotes: readonly string[]): number {
    return quotes.filter((quote) => this.find(quote).length > 0).length;
  }

  /** Only breaks a tie: the borrower's page, then the borrower's words, then the announcement. */
  richness(): number {
    if (this.input.kind === 'notice_body') {
      return 0;
    }
    return this.input.isPdf ? 2 : 1;
  }
}

export interface SourceDocument {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly url: string;
  readonly isPdf: boolean;
  readonly text: string;
}

/** The notice body and the most relevant readable documents, as candidates. */
export function sourceInputs(
  noticeBody: string | null,
  documents: readonly SourceDocument[],
): SourceInput[] {
  const inputs: SourceInput[] = [];
  if (noticeBody !== null && noticeBody !== '') {
    inputs.push({
      kind: 'notice_body',
      documentId: null,
      isPdf: false,
      text: noticeBody,
      html: true,
    });
  }
  for (const document of orderDocuments(documents).slice(0, MAX_SOURCE_CANDIDATES)) {
    inputs.push({
      kind: 'document',
      documentId: document.id,
      isPdf: document.isPdf,
      text: document.text,
      html: false,
    });
  }
  return inputs;
}

/**
 * The candidate that evidences the most quotes, ties to the richer read, and
 * earlier candidates on a full tie. With nothing to evidence the richest
 * candidate still opens: a reader with no extracted criteria is exactly the
 * one who wants to read the tender. Null when no candidate has any text.
 */
export function chooseSource(
  inputs: readonly SourceInput[],
  quotes: readonly string[],
): SourceCandidate | null {
  const evidence = quotes.filter((quote) => quote.trim() !== '');
  let best: { candidate: SourceCandidate; score: number; richness: number } | null = null;
  for (const input of inputs) {
    const candidate = new SourceCandidate(input);
    if (candidate.blocks.length === 0) {
      continue;
    }
    const score = candidate.score(evidence);
    const richness = candidate.richness();
    if (best === null || score > best.score || (score === best.score && richness > best.richness)) {
      best = { candidate, score, richness };
    }
  }
  return best?.candidate ?? null;
}
