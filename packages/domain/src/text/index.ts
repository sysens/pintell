export { canonical, canonicalLines, canonicalPlain } from './canonical.js';
export { decodeEntities } from './entities.js';
export { foldCase, foldWithOffsets, originalRange, type FoldedText } from './fold.js';
export {
  htmlToText,
  splitHtmlBlocks,
  tagSeparator,
  tokenizeHtml,
  SENTENCE_BREAK,
  type BlockTag,
  type HtmlBlock,
  type HtmlTag,
  type HtmlToken,
} from './html.js';
export { containsQuote, quoteNeedle, QuoteMatcher } from './quote.js';
export { sentenceRanges, splitSentences, type TextRange } from './sentences.js';
