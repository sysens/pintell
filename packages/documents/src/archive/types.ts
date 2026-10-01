/** The archive formats read, told apart by their first bytes. */
export type ArchiveFormat = 'zip' | 'rar' | '7z' | 'gzip' | 'tar';

/** One document read out of an archive. */
export interface ArchiveMember {
  /** Its path inside the archive, `/`-separated. */
  readonly path: string;
  readonly bytes: Uint8Array;
}

/**
 * Why an entry was left in the archive: only documents the pipeline reads are
 * taken out, one level deep, within the ceilings.
 */
export type ArchiveSkipReason =
  | 'not_a_document'
  | 'nested_archive'
  | 'encrypted'
  | 'too_large'
  | 'over_limit'
  | 'unreadable';

export interface SkippedMember {
  readonly path: string;
  readonly reason: ArchiveSkipReason;
}

/** An archive's documents, or why it could not be opened. Never thrown. */
export type ArchiveOutcome =
  | {
      readonly kind: 'expanded';
      readonly format: ArchiveFormat;
      readonly members: readonly ArchiveMember[];
      readonly skipped: readonly SkippedMember[];
    }
  | {
      readonly kind: 'failed';
      readonly reason: 'not_an_archive' | 'malformed' | 'encrypted';
      readonly detail: string;
    };

/** Ceilings on what one archive may yield, checked against its listing before inflating. */
export interface ArchiveLimits {
  readonly maxMembers: number;
  /** A single document; the pipeline's own ceiling on a download is 60 MB. */
  readonly maxMemberBytes: number;
  /** Everything taken out of one archive together. */
  readonly maxTotalBytes: number;
}

const MIB = 1024 * 1024;

export const DEFAULT_ARCHIVE_LIMITS: ArchiveLimits = {
  maxMembers: 40,
  maxMemberBytes: 60 * MIB,
  maxTotalBytes: 160 * MIB,
};
