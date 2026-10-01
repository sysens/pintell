import { ensureError } from '@pintell/contracts';

import { expectUpstreamFailure } from '../errors.js';
import { cleanText } from '../shared/text.js';
import {
  type EsrsSummary,
  type WorldBankProject,
  type WorldBankProjectDocument,
  mapDocument,
  mapProject,
  pickEsrs,
} from './project-mapper.js';
import {
  type ProjectAttempt,
  type ProjectRetrySettings,
  recordProjectAttempt,
} from './project-schedule.js';
import type { WorldBankProjectsClient } from './projects-client.js';

/** Everything one project sync learned, for the worker to persist in one go. */
export interface ProjectSyncResult {
  readonly projectId: string;
  /** Null when the metadata request failed or upstream has no such project. */
  readonly project: WorldBankProject | null;
  /** Null when documents were not read (metadata failed, or the documents request failed). */
  readonly documents: readonly WorldBankProjectDocument[] | null;
  /** Document records without an id, which could not be kept. */
  readonly documentsSkipped: number;
  /** Upstream held more documents than were read. */
  readonly documentsTruncated: boolean;
  readonly esrs: EsrsSummary | null;
  /** Why the attempt counts as failed; null for a clean run. */
  readonly failure: string | null;
  /** The row's new retry bookkeeping — written whatever the outcome. */
  readonly attempt: ProjectAttempt;
}

export interface ProjectSyncOptions extends ProjectRetrySettings {
  /** The row's `errorCount` before this attempt (0 for a project never tried). */
  readonly previousErrorCount: number;
  readonly now: Date;
  readonly withDocuments?: boolean;
  readonly signal?: AbortSignal;
}

/**
 * Fetches one project, its documents and its ESRS. Never throws for an
 * upstream failure — the caller is a batch that must survive one bad project —
 * but every path returns the attempt bookkeeping, so a failure arms the backoff.
 *
 * A project upstream does not know is a failure too: not an outage, but
 * without the backoff it would be asked for again every cycle. Returns null
 * for a blank id, which is nothing to sync.
 */
export async function syncProject(
  client: Pick<WorldBankProjectsClient, 'fetchProject' | 'fetchDocuments'>,
  rawProjectId: string,
  options: ProjectSyncOptions,
): Promise<ProjectSyncResult | null> {
  const projectId = cleanText(rawProjectId, 32);
  if (projectId === '') {
    return null;
  }
  const finish = (
    fields: Omit<ProjectSyncResult, 'projectId' | 'attempt' | 'failure'>,
    failure: string | null,
  ): ProjectSyncResult => ({
    projectId,
    ...fields,
    failure,
    attempt: recordProjectAttempt(options.previousErrorCount, failure, options.now, options),
  });
  const nothing = {
    project: null,
    documents: null,
    documentsSkipped: 0,
    documentsTruncated: false,
    esrs: null,
  };

  let project: WorldBankProject | null;
  try {
    const record = await client.fetchProject(projectId, options.signal);
    project = record === null ? null : mapProject(projectId, record);
  } catch (caught) {
    return finish(nothing, expectUpstreamFailure(ensureError(caught)).message);
  }
  let failure = project === null ? 'no project returned upstream' : null;

  if (options.withDocuments === false) {
    return finish({ ...nothing, project }, failure);
  }
  try {
    const page = await client.fetchDocuments(projectId, options.signal);
    const mapped = page.records.map((record) => mapDocument(record, projectId));
    const documents = mapped.filter((doc): doc is WorldBankProjectDocument => doc !== null);
    return finish(
      {
        project,
        documents,
        documentsSkipped: mapped.length - documents.length,
        documentsTruncated: page.truncated,
        esrs: pickEsrs(documents),
      },
      failure,
    );
  } catch (caught) {
    failure = `documents: ${expectUpstreamFailure(ensureError(caught)).message}`;
    return finish({ ...nothing, project }, failure);
  }
}
