import { Inject, Injectable } from '@nestjs/common';

import { AppError, notFound } from '../../common/errors/app-error.js';
import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import type { DocumentStateRecord } from './document-states.repository.js';

/** How soon a reader should ask again: one copy is a single request to the aggregator. */
const RETRY_AFTER_SECONDS = 10;

/**
 * A mirrored document whose bytes Pintell's bucket does not hold yet
 * (docs/MIRROR.md, "Document bytes"). In the mirror's write mode the first
 * read queues a copy from the aggregator and asks the reader to come back in
 * a few seconds; the API never waits on the aggregator itself. Anything else
 * without bytes is simply not there (404), as before the mirror.
 */
@Injectable()
export class MirroredBytes {
  constructor(
    @InjectConfig() private readonly config: ApiConfig,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
  ) {}

  async missing(record: DocumentStateRecord, requestId: string | undefined): Promise<AppError> {
    const copyable =
      this.config.mirror.mode === 'write' &&
      record.ifiId !== null &&
      record.ownerOrganizationId === null &&
      (record.status === 'fetched' || record.status === 'no_text');
    if (!copyable) {
      return notFound();
    }
    await this.jobs.enqueue(
      'mirror',
      'mirror-document-bytes',
      { documentId: record.id, reason: 'read' },
      requestId === undefined ? {} : { requestId },
    );
    return new AppError('service_unavailable', 503, undefined, {
      retryAfterSeconds: RETRY_AFTER_SECONDS,
    });
  }
}
