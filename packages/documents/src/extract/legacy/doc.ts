import { ensureError } from '@pintell/contracts';
import WordExtractor from 'word-extractor';

import { plainExtraction } from '../text-cap.js';
import type { ExtractionOutcome } from '../types.js';

/** word-extractor's words for a file it cannot open without a password. */
const ENCRYPTED = /encrypt|password/iu;

/**
 * Text of a Word 97–2003 file (`.doc`): the body, then text boxes, footnotes
 * and endnotes, as written (no quote folding, so quotes stay verbatim).
 * word-extractor reads the text streams only: no macro runs, no field is
 * updated, nothing outside the file is opened.
 */
export async function extractDoc(bytes: Uint8Array, maxChars: number): Promise<ExtractionOutcome> {
  try {
    const document = await new WordExtractor().extract(Buffer.from(bytes));
    const verbatim = { filterUnicode: false };
    const parts = [
      document.getBody(verbatim),
      document.getTextboxes({ ...verbatim, includeHeadersAndFooters: false }),
      document.getFootnotes(verbatim),
      document.getEndnotes(verbatim),
    ];
    const raw = parts.filter((part) => part.trim() !== '').join('\n\n');
    return { kind: 'ok', extraction: plainExtraction('doc', raw, maxChars) };
  } catch (caught) {
    const detail = ensureError(caught).message;
    return {
      kind: 'failed',
      format: 'doc',
      reason: ENCRYPTED.test(detail) ? 'encrypted' : 'malformed',
      detail,
    };
  }
}
