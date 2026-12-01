import type { JsonObject } from '@pintell/contracts';
import { createRunStats, type SyncRunStats } from '@pintell/sources';
import type { ExerciseCapture } from '@pintell/sources/ebrd';

import type { CapturedFileRun, SavedCapture } from './captured-files.js';

/** What one notice's read changed: documents newly linked to it, and how many left it. */
export interface NoticeOutcome {
  readonly kind: 'read' | 'no_ecepp_id' | 'no_exercise';
  readonly linked: readonly string[];
  readonly unlinked: number;
}

/** One `capture-ebrd-files` run's state, filled as it reads notice after notice. */
export interface Walk {
  readonly capture: ExerciseCapture & { readonly stats: SyncRunStats };
  readonly files: CapturedFileRun;
  /** Documents newly linked to a notice this run. */
  readonly linked: SavedCapture[];
  /** Notices read without an exercise (none on the page, or no ECEPP ID), by id. */
  readonly noExercise: string[];
  read: number;
  failed: number;
  unlinked: number;
  /** Why the run ended before its last due notice; null when it read them all. */
  stopped: 'response_manager' | 'time_budget' | 'upstream_failures' | null;
}

export function startWalk(capture: Omit<ExerciseCapture, 'stats'>, files: CapturedFileRun): Walk {
  return {
    capture: { ...capture, stats: createRunStats('ebrd') },
    files,
    linked: [],
    noExercise: [],
    read: 0,
    failed: 0,
    unlinked: 0,
    stopped: null,
  };
}

/** The job result: counts, the errors and session notes ECEPP left, never file contents. */
export function walkResult(walk: Walk, followUps: readonly string[]): JsonObject {
  const { stats } = walk.capture;
  return {
    read: walk.read,
    noExercise: walk.noExercise.length,
    ...(walk.noExercise.length === 0 ? {} : { noExerciseIds: [...walk.noExercise] }),
    failed: walk.failed,
    ...(walk.stopped === null ? {} : { stopped: walk.stopped }),
    filesCaptured: stats.filesCaptured,
    filesUnchanged: stats.filesUnchanged,
    filesFailed: stats.filesFailed,
    linked: walk.linked.length,
    unlinked: walk.unlinked,
    ...(walk.files.skipped.length === 0
      ? {}
      : { archiveMembersSkipped: walk.files.skipped.length }),
    errors: stats.errors,
    notes: stats.notes,
    captureFollowUps: [...followUps],
  };
}
