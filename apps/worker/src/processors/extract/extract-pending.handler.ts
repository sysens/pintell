import type { RequirementExtractor } from '@pintell/ai/extraction';
import type { ExtractionLayer } from '@pintell/contracts';
import {
  defaultLayers,
  layerLabel,
  layersToRead,
  pendingDecision,
  type PendingDecision,
  type ReadState,
} from '@pintell/domain/compliance';
import type { JobPayload } from '@pintell/jobs';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { Clock } from '../../infra/clock.js';
import { JobProducer } from '../../infra/job-producer.js';
import { WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext, JobResult } from '../../runtime/handler.js';
import { focusScope } from '../shared/focus.js';
import { REQUIREMENT_EXTRACTOR } from './extract-config.js';
import { ExtractionStore, type ReadCandidate } from './extraction-store.js';
import { PublicScanSweep, type SweptScans } from './public-scan-sweep.js';
import { affordableLayers, SpendGuard } from './spend-cap.js';

/**
 * Open focus notices examined per sweep. The live set is a few dozen (legacy:
 * ~30 open of 25 000 mirrored); the cap only bounds a misconfigured group.
 */
export const CANDIDATE_CAP = 1000;

/** A notice the sweep reads, and the layers still unread in it. */
export interface DueNotice {
  readonly noticeId: string;
  readonly layers: readonly ExtractionLayer[];
}

export interface PendingSelection {
  readonly due: readonly DueNotice[];
  readonly counts: Readonly<Record<PendingDecision, number>>;
}

/**
 * Pure: the notices a sweep reads, newest first, at most `limit`, each with
 * only the layers it still lacks — a degraded run's lost L2, or L3 for a
 * usable document fetched or linked since. The same `pendingDecision` the per-notice
 * job applies, so a notice the sweep offers is never one the job then skips.
 */
export function selectDue(
  candidates: readonly ReadCandidate[],
  layers: readonly ExtractionLayer[],
  force: boolean,
  limit: number,
): PendingSelection {
  const counts: Record<PendingDecision, number> = { read: 0, settled: 0, exhausted: 0 };
  const due: DueNotice[] = [];
  for (const candidate of candidates) {
    const state: ReadState = {
      requested: layers,
      runs: candidate.runs,
      latestDocumentAt: candidate.latestDocumentAt,
    };
    const decision = pendingDecision(state, force);
    counts[decision] += 1;
    if (decision === 'read' && due.length < limit) {
      due.push({ noticeId: candidate.noticeId, layers: layersToRead(state, force) });
    }
  }
  return { due, counts };
}

/**
 * The extraction safety net (L-30): the syncs queue new notices directly,
 * this catches what they missed and every notice whose documents arrived
 * after its last run. Bounded to the tenders a vendor can still bid on, and
 * to a known focus group — an unknown group widens what is stored, never
 * what is spent. While documents are read (L3 affordable), it also queues
 * the public scans those notices would read for transcription
 * (`PublicScanSweep`): once transcribed, they are read like any document
 * fetched since the last run.
 */
@Injectable()
export class ExtractPendingHandler {
  constructor(
    private readonly store: ExtractionStore,
    private readonly jobs: JobProducer,
    private readonly clock: Clock,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(REQUIREMENT_EXTRACTOR) private readonly extractor: RequirementExtractor | null,
    private readonly spend: SpendGuard,
    @Inject(PublicScanSweep) private readonly scans: Pick<PublicScanSweep, 'queue'>,
  ) {}

  async handle(payload: JobPayload<'extract-pending'>, context: JobContext): Promise<JobResult> {
    if (!this.settings.features.extraction) {
      return { enabled: false };
    }
    const scope = focusScope(this.settings.features);
    if (scope.members === null) {
      context.log.warn({ group: scope.group }, 'unknown focus group; extraction sweep skipped');
      return { enabled: true, skipped: 'unknown_focus_group', group: scope.group };
    }
    // The deepest set this deployment can pay for, as legacy did: L1 alone
    // without a key, the full stack with one — and L1 alone past a spend
    // ceiling, so the sweep never offers a notice the job would then skip.
    const wanted = payload.layers ?? [...defaultLayers(this.extractor !== null)];
    const cap = await this.spend.reached(wanted, this.clock.now());
    const layers = affordableLayers(wanted, cap);
    if (layers.length === 0) {
      return { enabled: true, skipped: 'spend_cap', cap };
    }
    const candidates = await this.store.readCandidates({
      now: this.clock.now(),
      members: scope.members,
      limit: CANDIDATE_CAP,
    });
    const selection = selectDue(candidates, layers, payload.force, payload.limit);
    const scans: SweptScans | null =
      this.extractor !== null && layers.includes('L3') ? await this.scans.queue(context) : null;
    if (selection.due.length > 0) {
      await this.jobs.enqueueMany(
        'extract',
        'extract-notice',
        selection.due.map((notice) => ({
          noticeId: notice.noticeId,
          layers: [...notice.layers],
          force: payload.force,
          reason: 'schedule' as const,
        })),
        { requestId: context.requestId },
      );
    }
    return {
      enabled: true,
      layers: layerLabel(layers),
      open: candidates.length,
      queued: selection.due.length,
      settled: selection.counts.settled,
      exhausted: selection.counts.exhausted,
      due: selection.counts.read,
      spendCap: cap,
      scans: scans === null ? null : { transcriptions: scans.transcriptions, copies: scans.copies },
    };
  }
}
