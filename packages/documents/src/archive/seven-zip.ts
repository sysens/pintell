import { ensureError } from '@pintell/contracts';
import sevenZipModule from '7z-wasm';

import { parseListing, selectMembers } from './listing.js';
import { archiveFormat } from './sniff.js';
import type { ArchiveLimits, ArchiveMember, ArchiveOutcome, SkippedMember } from './types.js';

const ARCHIVE_PATH = '/archive';
const OUT_DIR = '/out';
/**
 * A password no archive uses: an encrypted archive then fails at once with
 * "Wrong password" instead of waiting for one on stdin.
 */
const NO_PASSWORD = '-pnone';
/** No progress lines interleaved with the listing. */
const QUIET_PROGRESS = '-bsp0';

/** What 7-Zip wrote about an error, if it did; a warning (a damaged header it read past) is not one. */
function errorText(lines: readonly string[]): string | null {
  const text = lines
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ');
  return /\bERROR\b|Wrong password|Can(?:no|')t open/iu.test(text) ? text : null;
}

/**
 * 7-Zip's own failure: it throws a C++ exception (a bare number) past its
 * messages when, among others, an archive's very listing is encrypted.
 */
function thrownDetail(caught: Error, errors: readonly string[]): string {
  return errorText(errors) ?? `7-Zip could not read it, damaged or encrypted (${caught.message})`;
}

/**
 * The archive's documents, taken out one at a time with 7-Zip compiled to
 * WebAssembly (zip, RAR 4/5, 7z, gzip, tar). Everything happens in the
 * module's in-memory file system, so a member named `../../etc/passwd` never
 * reaches the disk; the listing is read first and only the entries that
 * `selectMembers` keeps are inflated. Never throws.
 */
export async function expandWithSevenZip(
  bytes: Uint8Array,
  limits: ArchiveLimits,
): Promise<ArchiveOutcome> {
  const format = archiveFormat(bytes);
  if (format === null) {
    return { kind: 'failed', reason: 'not_an_archive', detail: 'no archive signature' };
  }
  const output: string[] = [];
  const errors: string[] = [];
  try {
    const zip = await sevenZipModule.default({
      print: (line) => output.push(line),
      printErr: (line) => errors.push(line),
    });
    // Shared, not copied: an archive can be a few hundred MB. The file is read-only, so the
    // caller's bytes are never written.
    zip.FS.createDataFile('/', ARCHIVE_PATH.slice(1), bytes, true, false, true);
    zip.callMain(['l', '-slt', '-ba', QUIET_PROGRESS, NO_PASSWORD, ARCHIVE_PATH]);
    const listingError = errorText(errors);
    if (listingError !== null) {
      const encrypted = /password|encrypted/iu.test(listingError);
      return {
        kind: 'failed',
        reason: encrypted ? 'encrypted' : 'malformed',
        detail: listingError,
      };
    }
    const { selected, skipped } = selectMembers(parseListing(output), limits);
    zip.FS.mkdir(OUT_DIR);
    const members: ArchiveMember[] = [];
    const unreadable: SkippedMember[] = [];
    for (const entry of selected) {
      errors.length = 0;
      try {
        // `-spd`: the path is a name, not a wildcard, whatever brackets it holds.
        zip.callMain([
          'e',
          ARCHIVE_PATH,
          `-o${OUT_DIR}`,
          '-y',
          '-bso0',
          QUIET_PROGRESS,
          '-spd',
          NO_PASSWORD,
          entry.path,
        ]);
      } catch {
        // A damaged member costs itself only; what it left behind is cleared below.
      }
      const [name] = zip.FS.readdir(OUT_DIR).filter((item) => item !== '.' && item !== '..');
      const target = `${OUT_DIR}/${name ?? ''}`;
      if (name === undefined || errorText(errors) !== null) {
        unreadable.push({ path: entry.path, reason: 'unreadable' });
        if (name !== undefined) zip.FS.unlink(target);
        continue;
      }
      members.push({ path: entry.path, bytes: zip.FS.readFile(target) });
      zip.FS.unlink(target);
    }
    return { kind: 'expanded', format, members, skipped: [...skipped, ...unreadable] };
  } catch (caught) {
    return {
      kind: 'failed',
      reason: 'malformed',
      detail: thrownDetail(ensureError(caught), errors),
    };
  }
}
