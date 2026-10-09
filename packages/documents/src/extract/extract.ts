import { charsetOf, sniffFormat } from '../fetch/sniff.js';
import { decodeText } from './decode.js';
import { extractDocx } from './docx.js';
import { htmlBytesToText } from './html.js';
import { extractDoc } from './legacy/doc.js';
import { extractLegacyOfficeIsolated } from './legacy/isolated.js';
import { extractXls } from './legacy/xls.js';
import { extractPdfIsolated } from './pdf/isolated.js';
import { extractPdf } from './pdf/pdf.js';
import { plainExtraction } from './text-cap.js';
import type { IsolationOptions } from './thread-runner.js';
import { DEFAULT_MAX_TEXT_CHARS, type ExtractionOutcome, type ExtractOptions } from './types.js';
import { extractXlsx } from './xlsx.js';

/**
 * Pulls text (and, for PDFs, line geometry) out of whatever came back.
 *
 * The format comes from the bytes (`sniffFormat`) unless the caller already
 * sniffed it. Never throws for a bad file: an unreadable document is an
 * outcome the caller records, the same contract the fetcher holds for a dead
 * link.
 */
export async function extractDocument(
  bytes: Uint8Array,
  options: ExtractOptions = {},
): Promise<ExtractionOutcome> {
  const maxChars = options.maxChars ?? DEFAULT_MAX_TEXT_CHARS;
  const contentType = options.contentType ?? null;
  const isolation: IsolationOptions = options.transfer === true ? { transfer: true } : {};
  const format = options.format === undefined ? sniffFormat(bytes, contentType) : options.format;

  switch (format) {
    case 'pdf':
      return options.isolate === true
        ? extractPdfIsolated(bytes, maxChars, isolation)
        : extractPdf(bytes, maxChars);
    case 'doc':
      return options.isolate === true
        ? extractLegacyOfficeIsolated(bytes, 'doc', maxChars, isolation)
        : extractDoc(bytes, maxChars);
    case 'xls':
      return options.isolate === true
        ? extractLegacyOfficeIsolated(bytes, 'xls', maxChars, isolation)
        : extractXls(bytes, maxChars);
    case 'docx':
      return extractDocx(bytes, maxChars);
    case 'xlsx':
      return extractXlsx(bytes, maxChars);
    case 'html':
      return {
        kind: 'ok',
        extraction: plainExtraction(
          'html',
          htmlBytesToText(bytes, charsetOf(contentType)),
          maxChars,
        ),
      };
    case 'text':
      return {
        kind: 'ok',
        extraction: plainExtraction('text', decodeText(bytes, charsetOf(contentType)), maxChars),
      };
    case null:
      return {
        kind: 'unsupported',
        reason: `unrecognised format (content-type ${contentType ?? 'unknown'})`,
      };
  }
}
