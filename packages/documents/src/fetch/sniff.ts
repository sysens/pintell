import type { DocumentFormat } from '@pintell/contracts';

import { findZipEntry, listZipEntries } from '../internal/zip.js';
import { OLE_MAGIC, oleDocumentFormat } from './ole.js';

/**
 * File type is decided by the leading bytes, never by the URL suffix and never
 * by `Content-Type` alone: borrowers serve PDFs as `application/octet-stream`,
 * and a Drive link that has expired answers `text/html` with `.pdf` in the path.
 */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46]; // %PDF
const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // PK\3\4 — DOCX and XLSX are zip containers.
const HTML_SNIFF_BYTES = 2048;
const BINARY_SNIFF_BYTES = 1024;
/** Legacy: the access-wall check reads only the head of a page. */
export const ACCESS_WALL_SNIFF_BYTES = 20_000;

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((value, index) => bytes[index] === value);
}

/** `text/html; charset=utf-8` → `text/html`. */
export function mediaType(contentType: string | null | undefined): string {
  return (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

/** `charset` parameter of a Content-Type header, when present. */
export function charsetOf(contentType: string | null | undefined): string | null {
  const match = /;\s*charset\s*=\s*"?([\w.:-]+)"?/i.exec(contentType ?? '');
  return match?.[1]?.toLowerCase() ?? null;
}

/**
 * DOCX or XLSX, by the parts the archive's central directory lists.
 *
 * The legacy harvester called every zip a DOCX and let python-docx fail on the
 * spreadsheets; the directory says which it is without inflating anything.
 * Other zips (PPTX, plain archives) are `null`: no extractor reads them.
 */
export function zipDocumentFormat(bytes: Uint8Array): 'docx' | 'xlsx' | null {
  const entries = listZipEntries(bytes);
  if (entries === null) {
    return null;
  }
  if (findZipEntry(entries, 'word/document.xml') !== undefined) {
    return 'docx';
  }
  if (findZipEntry(entries, 'xl/workbook.xml') !== undefined) {
    return 'xlsx';
  }
  return null;
}

function looksLikeHtml(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, HTML_SNIFF_BYTES)).toString('latin1').toLowerCase();
  return head.includes('<html') || head.includes('<!doctype html');
}

/**
 * Excel's XML Spreadsheet 2003 format, which Excel saves as `.xls` (ADB's
 * Oracle reports export their evaluation tables in it): an XML declaration
 * naming Excel as the application, or the SpreadsheetML namespace.
 */
function looksLikeSpreadsheetXml(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, HTML_SNIFF_BYTES)).toString('latin1');
  return (
    head.trimStart().startsWith('<?xml') &&
    (head.includes('progid="Excel.Sheet"') ||
      head.includes('urn:schemas-microsoft-com:office:spreadsheet'))
  );
}

function hasUtf16Bom(bytes: Uint8Array): boolean {
  return (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
}

/** NUL bytes in the head of a non-UTF-16 payload mean binary, whatever the header claims. */
function looksBinary(bytes: Uint8Array): boolean {
  return !hasUtf16Bom(bytes) && bytes.subarray(0, BINARY_SNIFF_BYTES).includes(0);
}

/**
 * The format an extractor should read these bytes as, or `null`.
 *
 * Plain text only when the server (or, for an upload, the file extension)
 * says `text/*`. Sniffing text instead would decode any unrecognised binary
 * into replacement characters and report a document full of text that says
 * nothing — a wrong answer, where `null` is only a missing one.
 */
export function sniffFormat(
  bytes: Uint8Array,
  contentType: string | null | undefined,
): DocumentFormat | null {
  if (startsWith(bytes, PDF_MAGIC)) {
    return 'pdf';
  }
  if (startsWith(bytes, ZIP_MAGIC)) {
    return zipDocumentFormat(bytes);
  }
  if (startsWith(bytes, OLE_MAGIC)) {
    return oleDocumentFormat(bytes);
  }
  if (looksLikeSpreadsheetXml(bytes)) {
    return 'xls';
  }
  const type = mediaType(contentType);
  if (looksLikeHtml(bytes) || type === 'text/html' || type === 'application/xhtml+xml') {
    return looksBinary(bytes) ? null : 'html';
  }
  if (type.startsWith('text/') && !looksBinary(bytes)) {
    return 'text';
  }
  return null;
}

/** Extension for content-addressed storage, from the sniffed format. */
export function suffixForFormat(format: DocumentFormat | null): string {
  switch (format) {
    case 'pdf':
      return '.pdf';
    case 'docx':
      return '.docx';
    case 'xlsx':
      return '.xlsx';
    case 'doc':
      return '.doc';
    case 'xls':
      return '.xls';
    case 'html':
      return '.html';
    case 'text':
      return '.txt';
    case null:
      return '.bin';
  }
}

/**
 * Markers of a page that is a door rather than a document (the legacy
 * multilingual list, verbatim).
 */
const ACCESS_WALL =
  /request access|sign in|log in to continue|you need permission|accès refusé|acceso denegado|403 forbidden|not authorized/iu;

/**
 * Whether an HTML body is a sign-in wall or a "request access" page.
 *
 * Only ever asked of HTML: a PDF or a plain-text ToR that happens to say
 * "bidders must sign in to the e-GP portal" is content, not a wall. Drive
 * answers 200 with its request-access page, so the status code alone cannot
 * tell the two apart.
 */
export function isAccessWall(bytes: Uint8Array): boolean {
  const head = Buffer.from(bytes.subarray(0, ACCESS_WALL_SNIFF_BYTES)).toString('utf8');
  return ACCESS_WALL.test(head);
}
