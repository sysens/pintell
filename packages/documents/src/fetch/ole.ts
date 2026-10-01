import type { DocumentFormat } from '@pintell/contracts';

/**
 * The pre-2007 Office binaries are OLE compound files: a small FAT file system
 * whose directory names the streams. Word keeps its text in `WordDocument`,
 * Excel in `Workbook` (`Book` before Excel 97). Only the directory is read —
 * no stream is opened — so a hostile file costs a few table look-ups.
 */
export const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const HEADER_BYTES = 512;
const DIRECTORY_ENTRY_BYTES = 128;
/** Directory sectors read before giving up: Office files hold a handful. */
const MAX_DIRECTORY_SECTORS = 64;
/** FAT sector ids the header lists itself; more live in DIFAT sectors, never needed for a directory this small. */
const HEADER_DIFAT_ENTRIES = 109;
const END_OF_CHAIN = 0xfffffffe;

const STREAM_FORMATS: ReadonlyMap<string, DocumentFormat> = new Map([
  ['WordDocument', 'doc'],
  ['Workbook', 'xls'],
  ['Book', 'xls'],
]);

function u16(bytes: Uint8Array, at: number): number | null {
  const low = bytes[at];
  const high = bytes[at + 1];
  return low === undefined || high === undefined ? null : low | (high << 8);
}

function u32(bytes: Uint8Array, at: number): number | null {
  const low = u16(bytes, at);
  const high = u16(bytes, at + 2);
  return low === null || high === null ? null : low + high * 0x10000;
}

/** The byte offset of sector `sid`, or null when it lies outside the file. */
function sectorOffset(bytes: Uint8Array, sid: number, sectorBytes: number): number | null {
  const offset = HEADER_BYTES + sid * sectorBytes;
  return offset + sectorBytes <= bytes.length && sectorBytes >= HEADER_BYTES ? offset : null;
}

/** The sector after `sid` in its chain, read from the FAT the header lists. */
function nextSector(bytes: Uint8Array, sid: number, sectorBytes: number): number | null {
  const perSector = sectorBytes / 4;
  const fatIndex = Math.floor(sid / perSector);
  if (fatIndex >= HEADER_DIFAT_ENTRIES) {
    return null;
  }
  const fatSid = u32(bytes, 76 + fatIndex * 4);
  const fatOffset = fatSid === null ? null : sectorOffset(bytes, fatSid, sectorBytes);
  return fatOffset === null ? null : u32(bytes, fatOffset + (sid % perSector) * 4);
}

function entryName(bytes: Uint8Array, at: number): string {
  const length = Math.min(u16(bytes, at + 64) ?? 0, 64);
  // The length counts the terminating NUL; names are UTF-16LE.
  return Buffer.from(bytes.subarray(at, at + Math.max(length - 2, 0))).toString('utf16le');
}

/** `doc` or `xls` by the stream the compound file's directory names, else null. */
export function oleDocumentFormat(bytes: Uint8Array): DocumentFormat | null {
  const shift = u16(bytes, 30);
  const firstDirectory = u32(bytes, 48);
  if (shift === null || firstDirectory === null || (shift !== 9 && shift !== 12)) {
    return null;
  }
  const sectorBytes = 2 ** shift;
  let sid: number | null = firstDirectory;
  for (
    let read = 0;
    read < MAX_DIRECTORY_SECTORS && sid !== null && sid !== END_OF_CHAIN;
    read += 1
  ) {
    const offset = sectorOffset(bytes, sid, sectorBytes);
    if (offset === null) {
      return null;
    }
    for (let at = offset; at < offset + sectorBytes; at += DIRECTORY_ENTRY_BYTES) {
      const format = STREAM_FORMATS.get(entryName(bytes, at));
      if (format !== undefined) {
        return format;
      }
    }
    sid = nextSector(bytes, sid, sectorBytes);
  }
  return null;
}
