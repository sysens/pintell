import type { VocabularyEntry } from '@pintell/ai/extraction';
import type { JsonObject } from '@pintell/contracts';
import { type Database, type ExtractionSpend, publicExtractionSpend } from '@pintell/db';
import {
  analysisRequests,
  complianceScores,
  indexedSources,
  matchScores,
  noticeSummaries,
  notifications,
  organizationMembers,
  requirements,
} from '@pintell/db/schema';
import type { RunRecord } from '@pintell/domain/compliance';
import { noticeSourceKey } from '@pintell/search';
import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, inArray, isNull } from 'drizzle-orm';

import { DATABASE } from '../../infra/tokens.js';
import {
  activeKeyRows,
  linkedDocumentRows,
  noticeRow,
  publicRunRows,
  readCandidateRows,
  roleSlugRows,
  uploadReadSinceRow,
  uploadRow,
} from './extraction-reads.js';
import {
  type CandidateQuery,
  type ExtractionNotice,
  ExtractionStore,
  type KeyRow,
  type LinkedDocument,
  type ReadCandidate,
  type RunStart,
  type SummaryState,
  type UploadedDocument,
} from './extraction-store.js';
import { finishRunTransaction, insertRunningRun, markRunFailed } from './extraction-writes.js';
import type { RunWrite } from './run-write.js';

@Injectable()
export class DrizzleExtractionStore extends ExtractionStore {
  constructor(@Inject(DATABASE) private readonly db: Database) {
    super();
  }

  notice(noticeId: string): Promise<ExtractionNotice | null> {
    return noticeRow(this.db, noticeId);
  }

  linkedDocuments(noticeId: string, withText: boolean): Promise<LinkedDocument[]> {
    return linkedDocumentRows(this.db, noticeId, withText);
  }

  async publicRuns(noticeId: string): Promise<RunRecord[]> {
    return (await publicRunRows(this.db, [noticeId])).get(noticeId) ?? [];
  }

  publicKeys(noticeId: string): Promise<KeyRow[]> {
    return this.db
      .select({
        key: requirements.key,
        grounding: requirements.grounding,
        layer: requirements.layer,
      })
      .from(requirements)
      .where(and(eq(requirements.noticeId, noticeId), isNull(requirements.ownerOrganizationId)));
  }

  roleSlugs(): Promise<string[]> {
    return roleSlugRows(this.db);
  }

  keyVocabulary(): Promise<VocabularyEntry[]> {
    return activeKeyRows(this.db);
  }

  readCandidates(query: CandidateQuery): Promise<ReadCandidate[]> {
    return readCandidateRows(this.db, query);
  }

  upload(documentId: string): Promise<UploadedDocument | null> {
    return uploadRow(this.db, documentId);
  }

  uploadReadSince(documentId: string, since: Date): Promise<boolean> {
    return uploadReadSinceRow(this.db, documentId, since);
  }

  async summaryState(noticeId: string): Promise<SummaryState> {
    const [summary] = await this.db
      .select({ noticeId: noticeSummaries.noticeId })
      .from(noticeSummaries)
      .where(eq(noticeSummaries.noticeId, noticeId));
    const [counted] = await this.db
      .select({ rows: count() })
      .from(requirements)
      .where(and(eq(requirements.noticeId, noticeId), isNull(requirements.ownerOrganizationId)));
    return { hasSummary: summary !== undefined, requirements: counted?.rows ?? 0 };
  }

  startRun(start: RunStart): Promise<string> {
    return insertRunningRun(this.db, start);
  }

  finishRun(runId: string, write: RunWrite): Promise<void> {
    return finishRunTransaction(this.db, runId, write);
  }

  failRun(runId: string, error: string, now: Date): Promise<void> {
    return markRunFailed(this.db, runId, error, now);
  }

  publicSpend(now: Date): Promise<ExtractionSpend> {
    return publicExtractionSpend(this.db, now);
  }

  async scoredOrganizations(noticeId: string): Promise<string[]> {
    const compliance = await this.db
      .select({ organizationId: complianceScores.organizationId })
      .from(complianceScores)
      .where(eq(complianceScores.noticeId, noticeId));
    const match = await this.db
      .select({ organizationId: matchScores.organizationId })
      .from(matchScores)
      .where(eq(matchScores.noticeId, noticeId));
    return [...new Set([...compliance, ...match].map((row) => row.organizationId))].sort();
  }

  async isRequested(noticeId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ noticeId: analysisRequests.noticeId })
      .from(analysisRequests)
      .where(eq(analysisRequests.noticeId, noticeId))
      .limit(1);
    return row !== undefined;
  }

  async isIndexed(noticeId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ sourceKey: indexedSources.sourceKey })
      .from(indexedSources)
      .where(
        and(
          eq(indexedSources.sourceKey, noticeSourceKey(noticeId)),
          inArray(indexedSources.status, ['indexed', 'empty']),
        ),
      );
    return row !== undefined;
  }

  async members(organizationId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(eq(organizationMembers.organizationId, organizationId));
    return rows.map((row) => row.userId);
  }

  async notify(
    userIds: readonly string[],
    organizationId: string,
    type: string,
    payload: JsonObject,
  ): Promise<void> {
    if (userIds.length === 0) {
      return;
    }
    await this.db
      .insert(notifications)
      .values(userIds.map((userId) => ({ userId, organizationId, type, payload })));
  }
}
