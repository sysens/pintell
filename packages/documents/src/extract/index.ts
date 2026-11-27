export { decodeText } from './decode.js';
export { docxToHtml, extractDocx, MAX_OFFICE_UNZIPPED_BYTES } from './docx.js';
export { extractDocument } from './extract.js';
export { documentText, htmlBytesToText, htmlToText } from './html.js';
export { extractPdf } from './pdf/pdf.js';
export { splitPdfIsolated } from './pdf/split-isolated.js';
export { type PdfPart, type PdfSplitOptions, type PdfSplitOutcome, splitPdf } from './pdf/split.js';
export { finaliseText, TextCollector, type CappedText } from './text-cap.js';
export type { IsolationOptions } from './thread-runner.js';
export { DEFAULT_ISOLATED_PARSES, setIsolatedParseLimit } from './thread-slots.js';
export {
  DEFAULT_MAX_TEXT_CHARS,
  MAX_SPAN_LINES,
  MAX_SPAN_PAGES,
  MIN_SPAN_CHARS,
  MIN_USEFUL_CHARS,
  type Extraction,
  type ExtractionFailure,
  type ExtractionOutcome,
  type ExtractOptions,
  type PdfExtraction,
  type PdfSpan,
  type PlainExtraction,
} from './types.js';
export { extractXlsx } from './xlsx.js';
