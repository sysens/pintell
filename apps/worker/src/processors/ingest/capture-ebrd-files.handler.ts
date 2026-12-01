import { ensureError, type JsonObject } from '@pintell/contracts';
import type { JobPayload } from '@pintell/jobs';
import {
  type CapturedFileStore,
  expectUpstreamFailure,
  recordRunError,
  recordRunNote,
} from '@pintell/sources';
import {
  type EbrdExerciseReader,
  ebrdFileKeyPrefix,
  type EceppAccessedExercise,
  type ExerciseCapture,
  exerciseAttachments,
  noticeExercise,
} from '@pintell/sources/ebrd';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { LeaseStore } from '../../infra/lease.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { archiveSourceKey } from './captured-archive.js';
import { CapturedDocumentStore, type CapturedFileRun, CapturedFiles } from './captured-files.js';
import { type DueEbrdNotice, dueEbrdNotices } from './ebrd-files-due.js';
import { EbrdFileChecks, EbrdFilesStore } from './ebrd-files-store.js';
import { type NoticeOutcome, startWalk, type Walk, walkResult } from './ebrd-files-walk.js';
import { ListingExtras } from './listing-extras.js';
import { exclusiveSync } from './sync-session.js';
import { Upstreams } from './upstreams.js';

/** No exercise is started after this long: a run must leave the single-slot ingest queue. */
const RUN_BUDGET_MS = 20 * 60_000;
/** Notices failing one after another mean ECEPP or the session is down: the run stops. */
const FAILURES_BEFORE_STOP = 2;

/**
 * `capture-ebrd-files`: the ECEPP section files of open EBRD notices the
 * mirror writes (docs/ECEPP-OPPORTUNITY.md, "Mirrored notices").
 *
 * The feed lists only an EBRD notice's portal link: its qualification
 * criteria and requirements sit in the exercise behind ECEPP's sign-in. This
 * job opens each due notice's exercise in the worker's one ECEPP session,
 * downloads the files of the sections compliance reads whose version it does
 * not hold, links them to the notice and queues the notice's reading. It never
 * writes a notice row: those stay the mirror's, which leaves `ebrd:` links in
 * place (`feedMayUnlink`). Under the EBRD sync's lease, so it never shares the
 * session with a walk of Pintell's own sync.
 */
@Injectable()
export class CaptureEbrdFilesHandler {
  constructor(
    private readonly upstreams: Upstreams,
    private readonly store: EbrdFilesStore,
    private readonly checks: EbrdFileChecks,
    private readonly captured: CapturedFiles,
    private readonly links: CapturedDocumentStore,
    private readonly extras: ListingExtras,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    private readonly leases: LeaseStore,
  ) {}

  async handle(payload: JobPayload<'capture-ebrd-files'>, context: JobContext): Promise<JobResult> {
    const { features } = this.settings;
    // Switched off, only a run that names its notices goes ahead: the way to
    // try one notice before the hourly schedule is turned on.
    if (!features.ebrdFiles && payload.noticeIds === undefined) return { skipped: 'disabled' };
    if (!features.harvest) return { skipped: 'harvest_disabled' };
    const reader = this.upstreams.ebrdExercises;
    if (reader === null) return { skipped: 'no_ecepp_account' };
    return exclusiveSync(this.leases, 'ebrd', context.log, () =>
      this.#run(reader, payload, context),
    );
  }

  async #run(
    reader: EbrdExerciseReader,
    payload: JobPayload<'capture-ebrd-files'>,
    context: JobContext,
  ): Promise<JsonObject> {
    const started = this.clock.now();
    const open = await this.store.openNotices(started);
    const checked = await this.checks.read();
    const openIds = new Set(open.map((notice) => notice.id));
    await this.checks.forget([...checked.keys()].filter((id) => !openIds.has(id)));
    const { due, unknown } = dueEbrdNotices(open, checked, started, {
      ...(payload.noticeIds === undefined ? {} : { noticeIds: payload.noticeIds }),
    });
    const summary: JsonObject = {
      open: open.length,
      due: due.length,
      ...(unknown.length === 0 ? {} : { unknown: [...unknown] }),
    };
    if (due.length === 0) return summary;

    const files = this.captured.forRun();
    const walk = startWalk({ reader, files: this.#heldBy(files), signal: context.signal }, files);
    let thrown: Error | null = null;
    this.upstreams.ebrdSessionNotes.take();
    try {
      await this.#walk(walk, due, started);
    } catch (caught) {
      thrown = ensureError(caught);
    } finally {
      for (const note of this.upstreams.ebrdSessionNotes.take()) {
        recordRunNote(walk.capture.stats, note);
        context.log.warn({ note }, 'ECEPP session');
      }
    }
    // What was linked before a failure is handed on too: the next run finds
    // those files held and linked, and would never queue their reading.
    let followUps: readonly string[] = [];
    try {
      followUps = await this.#handOn(walk, context);
    } catch (caught) {
      if (thrown === null) throw caught;
      context.log.error({ err: ensureError(caught) }, 'ECEPP file follow-ups not queued');
    }
    if (thrown !== null) throw thrown;
    const result = { ...summary, ...walkResult(walk, followUps) };
    context.log.info(result, 'ECEPP files captured');
    return result;
  }

  /**
   * The due notices in turn. The account's Response Manager is read first: a
   * run that cannot read it cannot sign in, and touches no notice.
   */
  async #walk(walk: Walk, due: readonly DueEbrdNotice[], started: Date): Promise<void> {
    const { capture } = walk;
    let accessed: Map<string, EceppAccessedExercise>;
    try {
      const exercises = await capture.reader.accessedExercises(capture.signal);
      accessed = new Map(exercises.map((exercise) => [exercise.eceppId, exercise]));
    } catch (caught) {
      const failure = expectUpstreamFailure(ensureError(caught));
      recordRunError(capture.stats, `response manager: ${failure.message}`);
      walk.stopped = 'response_manager';
      return;
    }
    let failures = 0;
    for (const notice of due) {
      if (this.clock.now().getTime() - started.getTime() > RUN_BUDGET_MS) {
        walk.stopped = 'time_budget';
        return;
      }
      try {
        const outcome = await this.#notice(capture, accessed, notice);
        failures = 0;
        await this.checks.record(notice.id, this.clock.now());
        if (outcome.kind === 'read') walk.read += 1;
        else walk.noExercise += 1;
        walk.unlinked += outcome.unlinked;
        walk.linked.push(
          ...outcome.linked.map((documentId) => ({ documentId, noticeId: notice.id })),
        );
      } catch (caught) {
        const failure = expectUpstreamFailure(ensureError(caught));
        walk.failed += 1;
        failures += 1;
        // Not recorded as checked: the next run tries it again.
        recordRunError(capture.stats, `${notice.id}: ${failure.message}`);
        if (failures >= FAILURES_BEFORE_STOP) {
          walk.stopped = 'upstream_failures';
          return;
        }
      }
    }
  }

  /** One notice: its exercise, its files captured and linked, the ones it no longer offers unlinked. */
  async #notice(
    capture: ExerciseCapture,
    accessed: Map<string, EceppAccessedExercise>,
    notice: DueEbrdNotice,
  ): Promise<NoticeOutcome> {
    const eceppId =
      notice.eceppId ??
      (await this.upstreams.ebrd.fetchDetail(notice.displayId, capture.signal)).eceppId.trim();
    if (eceppId === '') return { kind: 'no_ecepp_id', linked: [], unlinked: 0 };
    const exercise = await noticeExercise(capture, accessed, notice.displayId, eceppId);
    if (exercise === null) return { kind: 'no_exercise', linked: [], unlinked: 0 };
    const prefix = ebrdFileKeyPrefix(notice.id);
    const before = await this.store.linkedCaptures(notice.id, prefix);
    const attachments = await exerciseAttachments(capture, exercise, notice.id);
    const read = attachments.flatMap((attachment) =>
      attachment.sourceKey === null
        ? []
        : [{ sourceKey: attachment.sourceKey, kind: attachment.kind, title: attachment.title }],
    );
    await this.links.link(notice.id, read);
    const after = await this.store.linkedCaptures(notice.id, prefix);
    // A file the exercise no longer offers (withdrawn, or moved to another
    // question) leaves the notice. Not when the read found none: a page whose
    // layout changed must not unlink every file.
    const offered = new Set(read.map((file) => file.sourceKey));
    const withdrawn =
      read.length === 0
        ? []
        : [...after]
            .filter(([, sourceKey]) => !offered.has(archiveSourceKey(sourceKey)))
            .map(([documentId]) => documentId);
    await this.store.unlink(notice.id, withdrawn);
    const linked = [...after.keys()].filter((id) => !before.has(id) && !withdrawn.includes(id));
    return { kind: 'read', linked, unlinked: withdrawn.length };
  }

  /**
   * Downloaded files are read like any new document. Files only linked again
   * (held, no download) need L3 forced, unless their notice also had a
   * download this run, whose reading takes every linked file along.
   */
  async #handOn(walk: Walk, context: JobContext): Promise<string[]> {
    const now = this.clock.now();
    const downloaded = new Set(walk.files.saved.map((capture) => capture.noticeId));
    const saved = new Set(walk.files.saved.map((capture) => capture.documentId));
    const relinked = walk.linked.filter(
      (capture) => !saved.has(capture.documentId) && !downloaded.has(capture.noticeId),
    );
    const queued = [
      ...(await this.extras.captureFollowUps(walk.files.saved, context, {
        now,
        extracting: new Set(),
      })),
      ...(await this.extras.relinkFollowUps(relinked, context, now)),
    ];
    return [...new Set(queued)];
  }

  /**
   * The run's file store, asked for what is held by source key: the files a
   * notice's exercise offered may be stored already but unlinked (the mirror
   * unlinked every capture of the EBRD sync's time), and are then linked again
   * without a download.
   */
  #heldBy(files: CapturedFileRun): CapturedFileStore {
    return {
      save: files.save,
      versions: (noticeId) => this.store.heldVersions(ebrdFileKeyPrefix(noticeId)),
    };
  }
}
