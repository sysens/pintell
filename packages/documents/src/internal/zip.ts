import { inflateRawSync } from 'node:zlib';

import { asBuffer } from './hash.js';

/**
 * Just enough of the zip format to tell a DOCX from an XLSX and to read the XML
 * parts of an XLSX, without a zip library.
 *
 * Only the central directory is trusted for sizes: local headers of files
 * written in streaming mode carry zeros and a trailing data descriptor instead.
 * ZIP64 archives are refused — they start at 4 GiB, far beyond the download cap.
 */
export interface ZipEntry {
  readonly name: string;
  readonly method: number;
  readonly encrypted: boolean;
  readonly compressedSize: number;
  readonly uncompressedSize: number;
  readonly localHeaderOffset: number;
}

export type ZipReadResult =
  | { readonly ok: true; readonly data: Buffer }
  | { readonly ok: false; readonly reason: 'too_large' | 'unsupported' | 'malformed' };

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const END_RECORD_LENGTH = 22;
const MAX_COMMENT_LENGTH = 0xffff;
const CENTRAL_HEADER_LENGTH = 46;
const LOCAL_HEADER_LENGTH = 30;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;
const FLAG_ENCRYPTED = 0x1;
const FLAG_UTF8_NAMES = 0x800;

function findEndRecord(buffer: Buffer): number {
  const last = buffer.length - END_RECORD_LENGTH;
  const first = Math.max(0, last - MAX_COMMENT_LENGTH);
  for (let offset = last; offset >= first; offset -= 1) {
    if (buffer.readUInt32LE(offset) === END_SIGNATURE) {
      return offset;
    }
  }
  return -1;
}

/** The archive's entries, or `null` when the bytes are not a readable zip. */
export function listZipEntries(bytes: Uint8Array): ZipEntry[] | null {
  const buffer = asBuffer(bytes);
  if (buffer.length < END_RECORD_LENGTH) {
    return null;
  }
  const end = findEndRecord(buffer);
  if (end < 0) {
    return null;
  }
  const count = buffer.readUInt16LE(end + 10);
  const directorySize = buffer.readUInt32LE(end + 12);
  const directoryOffset = buffer.readUInt32LE(end + 16);
  if (count === 0xffff || directoryOffset === 0xffffffff) {
    return null;
  }
  if (directoryOffset + directorySize > end) {
    return null;
  }

  const entries: ZipEntry[] = [];
  let cursor = directoryOffset;
  for (let index = 0; index < count; index += 1) {
    if (cursor + CENTRAL_HEADER_LENGTH > end || buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      return null;
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const nameStart = cursor + CENTRAL_HEADER_LENGTH;
    if (nameStart + nameLength > end) {
      return null;
    }
    const encoding = (flags & FLAG_UTF8_NAMES) !== 0 ? 'utf8' : 'latin1';
    entries.push({
      name: buffer.toString(encoding, nameStart, nameStart + nameLength),
      method: buffer.readUInt16LE(cursor + 10),
      encrypted: (flags & FLAG_ENCRYPTED) !== 0,
      compressedSize: buffer.readUInt32LE(cursor + 20),
      uncompressedSize: buffer.readUInt32LE(cursor + 24),
      localHeaderOffset: buffer.readUInt32LE(cursor + 42),
    });
    cursor = nameStart + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Finds a part by name. OPC part names are case-insensitive, and some
 * generators write `XL/Workbook.xml`, so the comparison is too.
 */
export function findZipEntry(entries: readonly ZipEntry[], name: string): ZipEntry | undefined {
  const wanted = name.toLowerCase();
  return entries.find((entry) => entry.name.toLowerCase() === wanted);
}

/**
 * Reads one entry, refusing to inflate past `maxBytes`.
 *
 * The declared size is checked first and the inflater is capped as well,
 * because a zip bomb lies in its directory: a few kilobytes that claim to be a
 * few kilobytes and inflate to gigabytes.
 */
export function readZipEntry(bytes: Uint8Array, entry: ZipEntry, maxBytes: number): ZipReadResult {
  if (entry.encrypted) {
    return { ok: false, reason: 'unsupported' };
  }
  if (entry.uncompressedSize > maxBytes) {
    return { ok: false, reason: 'too_large' };
  }
  const buffer = asBuffer(bytes);
  const header = entry.localHeaderOffset;
  if (
    header + LOCAL_HEADER_LENGTH > buffer.length ||
    buffer.readUInt32LE(header) !== LOCAL_SIGNATURE
  ) {
    return { ok: false, reason: 'malformed' };
  }
  const nameLength = buffer.readUInt16LE(header + 26);
  const extraLength = buffer.readUInt16LE(header + 28);
  const start = header + LOCAL_HEADER_LENGTH + nameLength + extraLength;
  const stop = start + entry.compressedSize;
  if (stop > buffer.length) {
    return { ok: false, reason: 'malformed' };
  }
  const raw = buffer.subarray(start, stop);

  if (entry.method === METHOD_STORED) {
    return { ok: true, data: Buffer.from(raw) };
  }
  if (entry.method !== METHOD_DEFLATE) {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    return { ok: true, data: inflateRawSync(raw, { maxOutputLength: maxBytes }) };
  } catch (error) {
    // Node reports an exceeded `maxOutputLength` as a RangeError; anything else
    // is a corrupt stream.
    return { ok: false, reason: error instanceof RangeError ? 'too_large' : 'malformed' };
  }
}
