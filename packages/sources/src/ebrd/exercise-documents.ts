import { type DocumentKind, ensureError } from '@pintell/contracts';

import { isUpstreamFailure } from '../errors.js';
import type { HttpDownload } from '../http/http-types.js';
import { type SyncRunStats, recordRunError, recordRunNote } from '../sync/run-stats.js';
import type { CapturedFileStore, SourceAttachment } from '../types.js';
import type { EceppAccessedExercise, EceppSection, EceppSectionFile } from './exercise-pages.js';

/** The signed-in reads an accessed exercise needs; `EbrdHttpClient` provides them. */
export interface EbrdExerciseReader {
  accessedExercises(signal?: AbortSignal): Promise<EceppAccessedExercise[]>;
  /** Opens a notice's Access Opportunity, registering interest; null when it offers none. */
  accessExercise(
    displayId: string,
    eceppId: string,
    signal?: AbortSignal,
  ): Promise<EceppAccessedExercise | null>;
  exerciseSections(exerciseId: string, signal?: AbortSignal): Promise<EceppSection[]>;
  /** `archive`: an archive to open on the host, read under the larger archive ceiling. */
  downloadFile(url: string, signal?: AbortSignal, archive?: boolean): Promise<HttpDownload>;
}

/** Read under the archive ceiling (RESPONSE_CAPS.archive); the host takes its documents out. */
const ARCHIVE_NAME = /\.(?:zip|rar|7z|tar|gz|tgz)$/iu;

/**
 * The sections whose files are downloaded and read. The qualification criteria
 * and the requirements (the terms of reference) are what compliance checks a
 * bidder against, so they take the kinds compliance reads first; an archive
 * there is downloaded too and the host reads the documents inside it (the
 * owner's choice, 2026-09-30: a works tender often publishes its Section VI as
 * one). Every other file is kept as a named link and never fetched: only the
 * signed-in session can open it.
 */
const READ_SECTIONS: readonly (readonly [RegExp, DocumentKind])[] = [
  [/eligibility|qualification/iu, 'rfp_section'],
  [/^\d+\.\s*(?:technical\s+)?requirements\b/iu, 'tor'],
];

export function sectionKind(label: string): DocumentKind | null {
  return READ_SECTIONS.find(([pattern]) => pattern.test(label))?.[1] ?? null;
}

/** What every captured file of the notice's exercise is keyed under. */
export function ebrdFileKeyPrefix(noticeId: string): string {
  return `ebrd:${noticeId}:`;
}

export function ebrdFileKey(noticeId: string, file: EceppSectionFile): string {
  return `${ebrdFileKeyPrefix(noticeId)}${file.fileId}`;
}

interface PlannedDownload {
  readonly attachment: SourceAttachment & { readonly sourceKey: string };
  readonly url: string;
}

/**
 * Every section file as an attachment of the notice. A file to read, archives
 * included, is a captured document (its name its version, so a replaced file
 * is read again); any other is a reference link titled with its section and
 * name.
 */
export function sectionAttachments(
  noticeId: string,
  sections: readonly EceppSection[],
): { attachments: SourceAttachment[]; downloads: PlannedDownload[] } {
  const attachments: SourceAttachment[] = [];
  const downloads: PlannedDownload[] = [];
  for (const section of sections) {
    const kind = sectionKind(section.label);
    for (const file of section.files) {
      if (kind === null) {
        attachments.push({
          title: `${section.label} — ${file.fileName}`,
          description: file.question,
          url: file.url,
          kind: 'reference_link',
          sourceKey: null,
          version: null,
        });
        continue;
      }
      const attachment = {
        title: file.fileName,
        description: section.label,
        url: null,
        kind,
        sourceKey: ebrdFileKey(noticeId, file),
        version: file.fileName,
      };
      attachments.push(attachment);
      downloads.push({ attachment, url: file.url });
    }
  }
  return { attachments, downloads };
}

export interface ExerciseCapture {
  readonly reader: EbrdExerciseReader;
  /** Where captured files go; null when harvesting is off, so nothing is downloaded. */
  readonly files: CapturedFileStore | null;
  readonly stats: SyncRunStats;
  readonly signal?: AbortSignal;
}

/** The exercises already on the account's Response Manager, by ECEPP ID. */
export async function accessedByEceppId(
  capture: ExerciseCapture,
): Promise<Map<string, EceppAccessedExercise>> {
  try {
    const exercises = await capture.reader.accessedExercises(capture.signal);
    return new Map(exercises.map((exercise) => [exercise.eceppId, exercise]));
  } catch (caught) {
    const error = ensureError(caught);
    if (!isUpstreamFailure(error)) throw error;
    recordRunError(capture.stats, `response manager: ${error.message}`);
    return new Map();
  }
}

/**
 * The notice's exercise: one the account accessed, else opened now through
 * Access Opportunity, so every notice read brings its documents along. Opening
 * one registers the account's interest with the buyer (the owner's standing
 * choice, 2026-09-29), so each opening is noted on the run.
 */
export async function noticeExercise(
  capture: ExerciseCapture,
  accessed: Map<string, EceppAccessedExercise>,
  displayId: string,
  eceppId: string,
): Promise<EceppAccessedExercise | null> {
  const held = accessed.get(eceppId);
  if (held !== undefined) return held;
  const opened = await capture.reader.accessExercise(displayId, eceppId, capture.signal);
  if (opened !== null) {
    accessed.set(eceppId, opened);
    recordRunNote(
      capture.stats,
      `ECEPP: accessed exercise ${opened.exerciseId} of notice ${displayId}; interest registered`,
    );
  }
  return opened;
}

/** The notice's attachments from its accessed exercise, with the files to read captured. */
export async function exerciseAttachments(
  capture: ExerciseCapture,
  exercise: EceppAccessedExercise,
  noticeId: string,
): Promise<SourceAttachment[]> {
  const sections = await capture.reader.exerciseSections(exercise.exerciseId, capture.signal);
  const { attachments, downloads } = sectionAttachments(noticeId, sections);
  if (capture.files !== null && downloads.length > 0) {
    await captureFiles(capture, capture.files, noticeId, downloads);
  }
  return attachments;
}

async function captureFiles(
  capture: ExerciseCapture,
  files: CapturedFileStore,
  noticeId: string,
  downloads: readonly PlannedDownload[],
): Promise<void> {
  const held = await files.versions(noticeId);
  for (const { attachment, url } of downloads) {
    if (held.get(attachment.sourceKey) === attachment.version) {
      capture.stats.filesUnchanged += 1;
      continue;
    }
    try {
      const file = await capture.reader.downloadFile(
        url,
        capture.signal,
        ARCHIVE_NAME.test(attachment.title),
      );
      await files.save({
        noticeId,
        attachment,
        bytes: file.bytes,
        contentType: file.contentType,
        // The page names the file in full; a served name may be cut or encoded.
        filename: attachment.title,
      });
      capture.stats.filesCaptured += 1;
    } catch (caught) {
      const error = ensureError(caught);
      if (!isUpstreamFailure(error)) throw error;
      capture.stats.filesFailed += 1;
      recordRunError(capture.stats, `${noticeId}: ${attachment.title}: ${error.message}`);
    }
  }
}
