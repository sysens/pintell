import type { ClaudeClient } from '@pintell/ai';
import type { NoticeSource } from '@pintell/contracts';
import { defaultLayers } from '@pintell/domain/compliance';
import {
  type CountryContext,
  type NoticeBatch,
  type ProjectRegistry,
  recordRunError,
  type SyncRunStats,
} from '@pintell/sources';
import { Inject, Injectable } from '@nestjs/common';

import type { WorkerSettings } from '../../config/env.js';
import { JobProducer } from '../../infra/job-producer.js';
import { CLAUDE_CLIENT, WORKER_SETTINGS } from '../../infra/tokens.js';
import type { JobContext } from '../../runtime/handler.js';
import { registration } from '../harvest/document-links.js';
import { DocumentStore } from '../harvest/document-store.js';
import { LinkStore } from '../harvest/link-store.js';
import { documentReadScope } from '../shared/focus.js';
import { CapturedDocumentStore, type SavedCapture } from './captured-files.js';
import { ProjectStore } from './project-store.js';
import {
  mirroredProjectRow,
  sourceProjectDocumentRows,
  statedProjectRow,
} from './source-project-rows.js';
import { SourceProjectStore } from './source-project-store.js';

const DAY_MS = 86_400_000;
/** Registry reads per run: a country's file serves all its projects, so this is generous. */
const PROJECTS_PER_RUN = 200;
/** A registry file that could not be read is asked for again after this long. */
const FAILED_RETRY_MS = DAY_MS;

/**
 * What a listing source's batch carries beyond its notices, written once the
 * notices exist: attachments linked (captured files by their source key,
 * cited pages by URL), the projects the notices state, and — after the walk —
 * the source's projects read from its registry. One implementation for every
 * source; the adapter decides what each carries.
 */
@Injectable()
export class ListingExtras {
  constructor(
    private readonly captured: CapturedDocumentStore,
    private readonly links: LinkStore,
    private readonly documents: DocumentStore,
    private readonly statedProjects: SourceProjectStore,
    private readonly projects: ProjectStore,
    private readonly jobs: JobProducer,
    @Inject(WORKER_SETTINGS) private readonly settings: WorkerSettings,
    @Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient | null,
  ) {}

  /** Links the batch's attachments and stores its stated projects; call after the notices are written. */
  async afterBatch(batch: NoticeBatch, now: Date): Promise<void> {
    for (const notice of batch.notices) {
      const files = notice.attachments.flatMap((attachment) =>
        attachment.sourceKey === null
          ? []
          : [{ sourceKey: attachment.sourceKey, kind: attachment.kind, title: attachment.title }],
      );
      await this.captured.link(notice.id, files);
      const pages = notice.attachments.flatMap((attachment) => {
        const link =
          attachment.url === null
            ? null
            : registration(attachment.url, attachment.kind, attachment.title);
        return link === null ? [] : [link];
      });
      await this.links.register(pages, notice.id);
    }
    await this.statedProjects.saveStated(
      batch.projects.map((project) => ({ id: project.id, set: statedProjectRow(project, now) })),
    );
  }

  /**
   * Reads the source's due projects from its registry. A project the registry
   * does not carry is asked about again after `refreshDays`; a registry that
   * could not be read fails the run's record for those projects only.
   */
  async mirrorProjects(
    source: NoticeSource,
    registry: ProjectRegistry,
    options: {
      readonly stats: SyncRunStats;
      readonly now: Date;
      readonly refreshDays: number;
      readonly countries: CountryContext;
      readonly signal: AbortSignal;
    },
  ): Promise<void> {
    const { now, stats } = options;
    const staleBefore = new Date(now.getTime() - options.refreshDays * DAY_MS);
    const due = await this.statedProjects.due(source, now, staleBefore, PROJECTS_PER_RUN);
    const mirror = registry.mirror(due, { countries: options.countries, signal: options.signal });
    for await (const result of mirror) {
      if (!result.ok) {
        recordRunError(stats, `project ${result.id}: ${result.error.message}`);
        await this.statedProjects.recordMiss(result.id, {
          at: now,
          retryAt: new Date(now.getTime() + FAILED_RETRY_MS),
          error: result.error.message,
          failed: true,
        });
        continue;
      }
      if (result.project === null) {
        await this.statedProjects.recordMiss(result.id, {
          at: now,
          retryAt: new Date(now.getTime() + options.refreshDays * DAY_MS),
          error: 'not in the registry',
          failed: false,
        });
        continue;
      }
      await this.projects.save(
        result.id,
        mirroredProjectRow(result.project, now),
        sourceProjectDocumentRows(result.project, now),
        null,
      );
      stats.projectsMirrored += 1;
    }
  }

  /**
   * Captured files are read like any fetched document: indexed, and the open
   * notices of the reading scope linking them extracted again — they are those notices' ToR
   * and RFP, which is what extraction reads first. A notice already queued for
   * extraction this run (a new one) is not queued twice: it reads its files then.
   */
  async captureFollowUps(
    saved: readonly SavedCapture[],
    context: JobContext,
    run: { readonly now: Date; readonly extracting: ReadonlySet<string> },
  ): Promise<string[]> {
    const { features } = this.settings;
    const options = { requestId: context.requestId };
    const documentIds = [...new Set(saved.map((capture) => capture.documentId))];
    const queued: string[] = [];
    if (features.indexing && documentIds.length > 0) {
      await this.jobs.enqueueMany(
        'index',
        'index-document',
        documentIds.map((documentId) => ({ documentId })),
        options,
      );
      queued.push('index-document');
    }
    const scope = documentReadScope(features);
    if (documentIds.length === 0) {
      return queued;
    }
    const noticeIds = new Set<string>();
    for (const documentId of documentIds) {
      const linking = await this.documents.openNoticesLinking(documentId, run.now, scope);
      for (const noticeId of linking.filter((id) => !run.extracting.has(id))) {
        noticeIds.add(noticeId);
      }
    }
    if (noticeIds.size === 0) {
      return queued;
    }
    const layers = [...defaultLayers(this.claude !== null)];
    await this.jobs.enqueueMany(
      'extract',
      'extract-notice',
      [...noticeIds].map((noticeId) => ({ noticeId, layers, reason: 'new_document' as const })),
      options,
    );
    queued.push('extract-notice');
    return queued;
  }

  /**
   * Files linked to a notice again without a new download (held from an
   * earlier capture, unlinked meanwhile). Their fetch time predates the
   * notice's last L3 read, so an ordinary pass would count L3 as read
   * (`pendingDecision`): each such open notice of the reading scope gets L3
   * alone, forced. Only for notices none of whose files was downloaded this
   * run: a download already makes L3 unread, and reads every linked file.
   */
  async relinkFollowUps(
    relinked: readonly SavedCapture[],
    context: JobContext,
    now: Date,
  ): Promise<string[]> {
    if (this.claude === null || relinked.length === 0) {
      return [];
    }
    const scope = documentReadScope(this.settings.features);
    const noticeIds = new Set<string>();
    for (const { documentId, noticeId } of relinked) {
      if (noticeIds.has(noticeId)) continue;
      const linking = await this.documents.openNoticesLinking(documentId, now, scope);
      if (linking.includes(noticeId)) noticeIds.add(noticeId);
    }
    if (noticeIds.size === 0) {
      return [];
    }
    await this.jobs.enqueueMany(
      'extract',
      'extract-notice',
      [...noticeIds].map((noticeId) => ({
        noticeId,
        layers: ['L3' as const],
        reason: 'new_document' as const,
        force: true,
      })),
      { requestId: context.requestId },
    );
    return ['extract-notice'];
  }
}
