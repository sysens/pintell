import type { ArchiveLimits, SkippedMember } from './types.js';

/** One entry of 7-Zip's technical listing (`l -slt`). */
export interface ListedEntry {
  readonly path: string;
  readonly size: number;
  readonly folder: boolean;
  readonly encrypted: boolean;
}

/**
 * The entries of a technical listing: blocks of `Key = value` lines split by
 * blank lines. A block naming the archive itself (it carries `Type`) is not an
 * entry.
 */
export function parseListing(lines: readonly string[]): ListedEntry[] {
  const entries: ListedEntry[] = [];
  let block = new Map<string, string>();
  const flush = (): void => {
    const path = block.get('Path');
    if (path !== undefined && path !== '' && !block.has('Type')) {
      const size = Number.parseInt(block.get('Size') ?? '', 10);
      entries.push({
        path: path.replaceAll('\\', '/'),
        size: Number.isFinite(size) && size >= 0 ? size : 0,
        folder: block.get('Folder') === '+' || (block.get('Attributes') ?? '').startsWith('D'),
        encrypted: block.get('Encrypted') === '+',
      });
    }
    block = new Map();
  };
  for (const line of lines) {
    const separator = line.indexOf(' = ');
    if (line.trim() === '') {
      flush();
    } else if (separator > 0) {
      block.set(line.slice(0, separator).trim(), line.slice(separator + 3));
    }
  }
  flush();
  return entries;
}

/** Documents the pipeline reads; everything else stays in the archive. */
const READABLE = /\.(?:pdf|docx?|xlsx?|txt|html?)$/iu;
const NESTED_ARCHIVE = /\.(?:zip|rar|7z|tar|gz|tgz|bz2|xz)$/iu;
/** Operating-system leftovers and Office lock files: never a document, never reported. */
const JUNK = /(?:^|\/)(?:__MACOSX\/|\._|~\$)|(?:^|\/)(?:thumbs\.db|\.ds_store|desktop\.ini)$/iu;

const byPath = (left: ListedEntry, right: ListedEntry): number =>
  left.path.localeCompare(right.path, 'en', { numeric: true });

/**
 * The entries to take out, in path order, and why the rest stay: documents
 * only, none encrypted, each and all together under the ceilings. Decided on
 * the listing's declared sizes, so nothing is inflated to find out.
 */
export function selectMembers(
  entries: readonly ListedEntry[],
  limits: ArchiveLimits,
): { selected: ListedEntry[]; skipped: SkippedMember[] } {
  const selected: ListedEntry[] = [];
  const skipped: SkippedMember[] = [];
  let total = 0;
  for (const entry of [...entries].sort(byPath)) {
    if (entry.folder || JUNK.test(entry.path)) {
      continue;
    }
    const skip = (reason: SkippedMember['reason']): void => {
      skipped.push({ path: entry.path, reason });
    };
    if (entry.encrypted) {
      skip('encrypted');
    } else if (NESTED_ARCHIVE.test(entry.path)) {
      skip('nested_archive');
    } else if (!READABLE.test(entry.path)) {
      skip('not_a_document');
    } else if (entry.size > limits.maxMemberBytes) {
      skip('too_large');
    } else if (selected.length >= limits.maxMembers || total + entry.size > limits.maxTotalBytes) {
      skip('over_limit');
    } else {
      selected.push(entry);
      total += entry.size;
    }
  }
  return { selected, skipped };
}
