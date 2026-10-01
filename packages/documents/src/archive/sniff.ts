import { zipDocumentFormat } from '../fetch/sniff.js';
import type { ArchiveFormat } from './types.js';

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04]; // PK\3\4
const RAR_MAGIC = [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07]; // Rar!\x1a\x07, RAR 4 and 5
const SEVEN_ZIP_MAGIC = [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]; // 7z\xbc\xaf\x27\x1c
const GZIP_MAGIC = [0x1f, 0x8b];
const TAR_MAGIC = [0x75, 0x73, 0x74, 0x61, 0x72]; // "ustar" at offset 257
const TAR_MAGIC_OFFSET = 257;

function hasMagic(bytes: Uint8Array, magic: readonly number[], offset = 0): boolean {
  return (
    bytes.length >= offset + magic.length &&
    magic.every((byte, index) => bytes[offset + index] === byte)
  );
}

/**
 * The archive format of `bytes`, or null for anything else. A DOCX or XLSX is
 * a zip too, but a document: only a zip no extractor reads counts as an
 * archive to open.
 */
export function archiveFormat(bytes: Uint8Array): ArchiveFormat | null {
  if (hasMagic(bytes, ZIP_MAGIC)) {
    return zipDocumentFormat(bytes) === null ? 'zip' : null;
  }
  if (hasMagic(bytes, RAR_MAGIC)) {
    return 'rar';
  }
  if (hasMagic(bytes, SEVEN_ZIP_MAGIC)) {
    return '7z';
  }
  if (hasMagic(bytes, GZIP_MAGIC)) {
    return 'gzip';
  }
  if (hasMagic(bytes, TAR_MAGIC, TAR_MAGIC_OFFSET)) {
    return 'tar';
  }
  return null;
}
