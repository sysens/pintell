import {
  type Discrepancy,
  type EntityKey,
  type FeedPosition,
  type MirrorReads,
  type MirrorState,
  MirrorStore,
  type MirrorTx,
  type RunRecord,
} from '../store.js';
import { discrepancyKey, emptyData, type MemoryData } from './memory-data.js';
import { MemoryMirrorTx } from './memory-tx.js';

/**
 * The mirror store over maps, for tests of the pull without a database. A
 * transaction works on a copy and commits it only when the work resolves, so
 * a failure mid-batch leaves the data (and the cursor) as they were.
 */
export class MemoryMirrorStore extends MirrorStore {
  data: MemoryData = emptyData();
  /** Fail the next transaction after its work ran (a commit that never happens). */
  failNextCommit = false;
  /** Every focus question asked: the documents and the countries. */
  readonly focusAsked: {
    readonly ids: readonly string[];
    readonly countries: readonly string[] | null;
  }[] = [];
  /** Documents an open focus notice links, as a test declares them. */
  focus = new Set<string>();

  state(): Promise<MirrorState> {
    return Promise.resolve(this.data.state);
  }

  reads(): MirrorReads {
    return new MemoryMirrorTx(this.data);
  }

  async transaction<T>(work: (tx: MirrorTx) => Promise<T>): Promise<T> {
    const draft = structuredClone(this.data);
    const result = await work(new MemoryMirrorTx(draft));
    if (this.failNextCommit) {
      this.failNextCommit = false;
      throw new Error('commit failed');
    }
    this.data = draft;
    return result;
  }

  saveCursor(position: FeedPosition): Promise<void> {
    return new MemoryMirrorTx(this.data).saveCursor(position);
  }

  recordDiscrepancies(
    found: readonly Discrepancy[],
    compared: readonly EntityKey[],
  ): Promise<void> {
    for (const key of compared) {
      for (const [stored, item] of this.data.discrepancies) {
        const still = found.some((next) => discrepancyKey(next) === discrepancyKey(item));
        if (item.entity === key.entity && item.entityId === key.entityId && !still) {
          this.data.discrepancies.delete(stored);
        }
      }
    }
    for (const item of found) {
      this.data.discrepancies.set(discrepancyKey(item), item);
    }
    return Promise.resolve();
  }

  recordRun(run: RunRecord): Promise<void> {
    this.data.runs.push(run);
    return Promise.resolve();
  }

  focusDocuments(
    documentIds: readonly string[],
    _now: Date,
    countries: readonly string[] | null,
  ): Promise<string[]> {
    this.focusAsked.push({ ids: documentIds, countries });
    return Promise.resolve(documentIds.filter((id) => this.focus.has(id)));
  }

  /** As the Drizzle store: World Bank notices only, a project only with a live one. */
  radarTargets(
    written: Readonly<Record<'noticeIds' | 'projectIds', readonly string[]>>,
  ): Promise<{ projectIds: string[]; noticeIds: string[] }> {
    const worldBank = [...this.data.notices.values()].filter((row) => row.source === 'worldbank');
    const touched = worldBank.filter((row) => written.noticeIds.includes(row.id));
    const projects = worldBank.flatMap((row) =>
      row.projectId !== null &&
      row.projectId !== undefined &&
      written.projectIds.includes(row.projectId) &&
      (row.upstreamDeletedAt ?? null) === null
        ? [row.projectId]
        : [],
    );
    return Promise.resolve({
      projectIds: [
        ...new Set([
          ...touched.flatMap((row) => (row.projectId ? [row.projectId] : [])),
          ...projects,
        ]),
      ],
      noticeIds: touched.filter((row) => !row.projectId).map((row) => row.id),
    });
  }
}
