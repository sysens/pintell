import { archiveFormat, expandArchive, type SkippedMember } from '@pintell/documents/archive';
import type { CapturedFile } from '@pintell/sources';

/**
 * Joins an archive's source key and a member's path inside it, as in
 * `ebrd:EBRD-45789053:36306236:0!/Section VI/VI-1 Specification.pdf`. A source
 * key never holds it, so the archive a member came from is always recoverable.
 */
export const ARCHIVE_MEMBER_SEPARATOR = '!/';

export function memberSourceKey(archiveKey: string, path: string): string {
  return `${archiveKey}${ARCHIVE_MEMBER_SEPARATOR}${path}`;
}

/** The source key of the archive a member came from; a key of no member is its own. */
export function archiveSourceKey(sourceKey: string): string {
  const at = sourceKey.indexOf(ARCHIVE_MEMBER_SEPARATOR);
  return at < 0 ? sourceKey : sourceKey.slice(0, at);
}

/** The media type a sniffer needs for plain text; binary formats sniff from their bytes. */
function memberContentType(path: string): string {
  if (/\.txt$/iu.test(path)) return 'text/plain';
  if (/\.html?$/iu.test(path)) return 'text/html';
  return 'application/octet-stream';
}

export type CapturedArchive =
  | { readonly kind: 'expanded'; readonly members: CapturedFile[]; readonly skipped: readonly SkippedMember[] }
  | { readonly kind: 'kept'; readonly reason: string };

/**
 * A captured archive as the documents inside it, each one a captured file of
 * its own: keyed under the archive's key, versioned with it, and named after
 * the archive's section and the archive (`6. Requirements — Section VI.7z`),
 * its own file name beside that. `kept` when the file is no archive, or one
 * with nothing to read, which is then stored whole and so still named, dated
 * and not fetched again.
 */
export async function expandCapturedArchive(file: CapturedFile): Promise<CapturedArchive> {
  if (archiveFormat(file.bytes) === null) {
    return { kind: 'kept', reason: 'not an archive' };
  }
  const outcome = await expandArchive(file.bytes, { isolate: true });
  if (outcome.kind === 'failed') {
    return { kind: 'kept', reason: `${outcome.reason}: ${outcome.detail}` };
  }
  if (outcome.members.length === 0) {
    return { kind: 'kept', reason: 'no document inside' };
  }
  const { attachment } = file;
  const archiveName = file.filename ?? attachment.title;
  const members = outcome.members.map(
    (member): CapturedFile => ({
      noticeId: file.noticeId,
      attachment: {
        ...attachment,
        sourceKey: memberSourceKey(attachment.sourceKey, member.path),
        description:
          attachment.description === '' ? archiveName : `${attachment.description} — ${archiveName}`,
      },
      bytes: member.bytes,
      contentType: memberContentType(member.path),
      filename: member.path,
    }),
  );
  return { kind: 'expanded', members, skipped: outcome.skipped };
}
