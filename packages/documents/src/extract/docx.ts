import { ensureError } from '@pintell/contracts';
import mammoth from 'mammoth';

import { asBuffer } from '../internal/hash.js';
import { listZipEntries } from '../internal/zip.js';
import { htmlToText } from './html.js';
import { plainExtraction } from './text-cap.js';
import type { ExtractionOutcome } from './types.js';

/**
 * Ceiling on the declared uncompressed size of an Office file. mammoth (via
 * JSZip) inflates parts in full, so a zip bomb has to be stopped before it is
 * handed over; real 60 MB documents inflate to a small multiple of that.
 */
export const MAX_OFFICE_UNZIPPED_BYTES = 512 * 1024 * 1024;

/**
 * Word's Title style sits above every heading; mammoth maps only `Heading n`
 * by default. Matched by name and by style id, since a document without a
 * styles part carries only the id.
 */
const STYLE_MAP = ["p[style-name='Title'] => h1:fresh", 'p.Title => h1:fresh'];

export type OfficePreflight =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'malformed' | 'too_large'; readonly detail: string };

/** Reads the zip directory and refuses archives that would inflate past the ceiling. */
export function preflightOfficeZip(bytes: Uint8Array): OfficePreflight {
  const entries = listZipEntries(bytes);
  if (entries === null) {
    return { ok: false, reason: 'malformed', detail: 'not a readable zip archive' };
  }
  const declared = entries.reduce((total, entry) => total + entry.uncompressedSize, 0);
  if (declared > MAX_OFFICE_UNZIPPED_BYTES) {
    return { ok: false, reason: 'too_large', detail: `declares ${declared} uncompressed bytes` };
  }
  return { ok: true };
}

/**
 * A Word document as HTML, headings and tables preserved.
 *
 * Images are replaced by empty `<img>` tags instead of being inlined as data
 * URIs (mammoth's default), which would multiply the size of a scanned annex
 * for no text. External file access stays off: a document may reference
 * files by path, and reading them would be a local-file disclosure.
 */
export async function docxToHtml(bytes: Uint8Array): Promise<string> {
  const result = await mammoth.convertToHtml(
    { buffer: asBuffer(bytes) },
    {
      styleMap: STYLE_MAP,
      externalFileAccess: false,
      ignoreEmptyParagraphs: true,
      convertImage: mammoth.images.imgElement(() => Promise.resolve({ src: '' })),
    },
  );
  return result.value;
}

/**
 * DOCX text in document order, with every table row as one ` | `-separated
 * line. The legacy extractor read paragraphs and then tables, which moved every
 * table to the end of the text — under whichever heading happened to be last.
 */
export async function extractDocx(bytes: Uint8Array, maxChars: number): Promise<ExtractionOutcome> {
  const preflight = preflightOfficeZip(bytes);
  if (!preflight.ok) {
    return { kind: 'failed', format: 'docx', reason: preflight.reason, detail: preflight.detail };
  }
  let html: string;
  try {
    html = await docxToHtml(bytes);
  } catch (error) {
    const failure = ensureError(error);
    return {
      kind: 'failed',
      format: 'docx',
      reason: 'malformed',
      detail: `docx conversion failed: ${failure.message}`,
    };
  }
  return { kind: 'ok', extraction: plainExtraction('docx', htmlToText(html), maxChars) };
}
