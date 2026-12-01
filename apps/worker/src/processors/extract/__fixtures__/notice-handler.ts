import { RequirementExtractor } from '@pintell/ai/extraction';

import type { FeatureFlags } from '../../../config/env.js';
import {
  FixedClock,
  MemoryLeaseStore,
  RecordingJobProducer,
  RecordingReporter,
  testSettings,
} from '../../../testing/fakes.js';
import { ExtractNoticeHandler } from '../extract-notice.handler.js';
import { FollowUpQueue } from '../follow-ups.js';
import type { PublicScanSweep } from '../public-scan-sweep.js';
import type { ScanQuoteCheck } from '../scan-quote-check.js';
import { SpendGuard } from '../spend-cap.js';
import {
  answer,
  EXPERIENCE_QUOTE,
  NOTICE_BODY,
  requirementRow,
  type ScriptedClaude,
  SUMMARY,
} from './claude.js';
import { MemoryExtractionStore } from './memory-extraction-store.js';

export const NOW = new Date('2026-09-24T08:00:00.000Z');
export const CAPS = { dailyUsd: 5, monthlyUsd: 50 };

/** No document of the pass is a transcribed scan: nothing is read a second time. */
export const NO_SCANS: Pick<ScanQuoteCheck, 'check'> = { check: () => Promise.resolve(null) };

/** Records the notices whose scans a pass asked to have queued. */
export class RecordingScanQueue implements Pick<PublicScanSweep, 'queueFor'> {
  readonly notices: string[] = [];
  /** Whether the notice has a scan being transcribed, as the store would say. */
  awaiting = false;

  queueFor(noticeId: string) {
    this.notices.push(noticeId);
    return Promise.resolve({ transcriptions: 0, copies: 0, awaiting: this.awaiting });
  }
}

/** An `ExtractNoticeHandler` over memory doubles, with OP-1 stored and room under the ceilings. */
export function setupNoticeHandler(
  features: Partial<FeatureFlags>,
  claude: ScriptedClaude | null,
  scanCheck: Pick<ScanQuoteCheck, 'check'> = NO_SCANS,
) {
  const store = new MemoryExtractionStore();
  store.notices.set('OP-1', {
    id: 'OP-1',
    noticeType: 'Invitation for Bids',
    noticeDate: '2026-09-01',
    bodyHtml: NOTICE_BODY,
    deadlineAt: new Date('2026-10-15T12:00:00.000Z'),
  });
  const jobs = new RecordingJobProducer();
  const clock = new FixedClock(NOW);
  const reporter = new RecordingReporter();
  const leases = new MemoryLeaseStore();
  const scans = new RecordingScanQueue();
  const spend = new SpendGuard(store.ledger, CAPS, 'claude-opus-5', clock);
  const handler = new ExtractNoticeHandler(
    store,
    jobs,
    new FollowUpQueue(reporter),
    clock,
    testSettings({ extraction: true, ...features }),
    claude === null ? null : new RequirementExtractor(claude),
    spend,
    reporter,
    leases,
    scanCheck,
    scans,
  );
  return { store, jobs, clock, handler, reporter, leases, spend, scans };
}

export const experienceAnswer = (confidence = 0.9) =>
  answer({
    requirements: [requirementRow('general_experience_years', EXPERIENCE_QUOTE)],
    scopeSummary: SUMMARY,
    extractionConfidence: confidence,
  });

export const NOTICE_JOB = {
  noticeId: 'OP-1',
  layers: ['L1' as const, 'L2' as const],
  force: false,
  reason: 'new_notice' as const,
};
