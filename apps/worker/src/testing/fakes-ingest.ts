import type { JsonObject, NoticeSource, SyncRunStatus } from '@pintell/contracts';
import type { SyncRunStats, StoredListingState } from '@pintell/sources';
import { resolveAdbConfig } from '@pintell/sources/adb';
import { resolveAiibConfig } from '@pintell/sources/aiib';
import { resolveEbrdConfig } from '@pintell/sources/ebrd';
import {
  type NoticePage,
  type NoticePageResult,
  type PageRequest,
  resolveWorldBankConfig,
  resolveWorldBankProjectsConfig,
} from '@pintell/sources/worldbank';

import { FollowUpDispatcher } from '../processors/ingest/follow-ups.js';
import type { StoredNoticeState } from '../processors/ingest/notice-row.js';
import { NoticeStore, type NoticeWriteBatch } from '../processors/ingest/notice-store.js';
import { SyncRunStore } from '../processors/ingest/sync-run-store.js';
import { SessionNotes, type Upstreams } from '../processors/ingest/upstreams.js';
import { RecordingJobProducer, RecordingReporter } from './fakes.js';

/** Test doubles for the ingest processors. Excluded from the build. */

const offline = (): Promise<never> => Promise.reject(new Error('no network in tests'));

// Rejects on the first read: the walks under test do not use the paging iterators.
async function* noPages(): AsyncGenerator<never> {
  await offline();
  yield* [];
}

export interface ScriptedWorldBank {
  /** Answers the backfill's single-page reads. */
  readonly fetchPage?: (request: PageRequest) => Promise<NoticePage>;
  /** What the incremental walk's iterator yields, per request filter set. */
  readonly pages?: (filters: Readonly<Record<string, string>>) => readonly NoticePageResult[];
  /** Scripted doubles of the other upstreams; each refuses every call when absent. */
  readonly adb?: Upstreams['adb'];
  readonly adbProjects?: Upstreams['adbProjects'];
  readonly ebrd?: Upstreams['ebrd'];
  readonly aiib?: Upstreams['aiib'];
  readonly ebrdSessionNotes?: SessionNotes;
  readonly ebrdExercises?: Upstreams['ebrdExercises'];
  readonly projects?: Upstreams['projects'];
  readonly staff?: Upstreams['staff'];
  readonly logos?: Upstreams['logos'];
}

/** Upstreams whose reads are scripted; a client the script leaves out refuses. */
export function fakeUpstreams(script: ScriptedWorldBank = {}): Upstreams {
  const { pages } = script;
  return {
    onModuleDestroy: () => Promise.resolve(),
    worldBankConfig: resolveWorldBankConfig({
      userAgent: 'PintellTest/1.0',
      backfillPageDelayMs: 0,
    }),
    worldBank: {
      fetchPage: script.fetchPage ?? offline,
      iteratePages:
        pages === undefined
          ? noPages
          : async function* (options) {
              await Promise.resolve();
              yield* pages(options.filters ?? {});
            },
    },
    adbConfig: resolveAdbConfig({ userAgent: 'PintellTest/1.0' }),
    adb: script.adb ?? { iterateListingPages: noPages, readCsrn: offline, assignments: offline },
    adbProjects: script.adbProjects ?? { mirror: noPages },
    ebrdConfig: resolveEbrdConfig({ userAgent: 'PintellTest/1.0' }),
    ebrd: script.ebrd ?? {
      fetchListing: offline,
      fetchDetail: offline,
      noticeUrl: (id) => `https://ebrd.test/${id}`,
    },
    ebrdSessionNotes: script.ebrdSessionNotes ?? new SessionNotes(),
    ebrdExercises: script.ebrdExercises ?? null,
    aiibConfig: resolveAiibConfig({ userAgent: 'PintellTest/1.0' }),
    aiib: script.aiib ?? { fetchListing: offline },
    projectsConfig: resolveWorldBankProjectsConfig({ userAgent: 'PintellTest/1.0' }),
    projects: script.projects ?? {
      fetchProject: offline,
      fetchDocuments: offline,
      fetchPipeline: offline,
    },
    staff: script.staff ?? { lookup: offline },
    logos: script.logos ?? { fetch: offline },
  };
}

/** A procnotices record the World Bank mapper accepts. */
export function worldBankRecord(id: string, country = 'Uzbekistan'): JsonObject {
  return {
    id,
    notice_type: 'Request for Expression of Interest',
    notice_status: 'Published',
    noticedate: '2026-09-01',
    submission_deadline_date: '2026-10-15',
    submission_deadline_time: '17:00',
    project_ctry_name: country,
    project_id: 'P123456',
    project_name: 'Regional Roads Project',
    bid_description: 'Consulting services for road supervision',
    procurement_group: 'CS',
    procurement_method_code: 'QCBS',
    notice_text: '<p>Consulting services.</p>',
  };
}

export class MemoryNoticeStore extends NoticeStore {
  readonly batches: NoticeWriteBatch[] = [];

  storedState(): Promise<ReadonlyMap<string, StoredNoticeState>> {
    return Promise.resolve(new Map());
  }

  listingState(): Promise<ReadonlyMap<string, StoredListingState>> {
    return Promise.resolve(new Map());
  }

  write(batch: NoticeWriteBatch): Promise<{ readonly inserted: readonly string[] }> {
    this.batches.push(batch);
    return Promise.resolve({ inserted: batch.inserts.map((row) => row.id) });
  }
}

export class MemorySyncRunStore extends SyncRunStore {
  readonly started: { source: NoticeSource; trigger: string; details: JsonObject }[] = [];
  readonly finished: {
    runId: string;
    status: Exclude<SyncRunStatus, 'running'>;
    errors: string[];
    notes: string[];
  }[] = [];

  start(source: NoticeSource, trigger: string, details: JsonObject): Promise<string> {
    this.started.push({ source, trigger, details });
    return Promise.resolve(`run-${this.started.length}`);
  }

  finish(
    runId: string,
    stats: SyncRunStats,
    status: Exclude<SyncRunStatus, 'running'>,
  ): Promise<void> {
    this.finished.push({ runId, status, errors: [...stats.errors], notes: [...stats.notes] });
    return Promise.resolve();
  }
}

export function recordingFollowUps(jobs: RecordingJobProducer = new RecordingJobProducer()): {
  readonly dispatcher: FollowUpDispatcher;
  readonly jobs: RecordingJobProducer;
} {
  return { dispatcher: new FollowUpDispatcher(jobs, new RecordingReporter(), null), jobs };
}
