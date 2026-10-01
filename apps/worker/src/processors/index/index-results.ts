import type { JsonObject } from '@pintell/contracts';
import type { IndexSourceResult } from '@pintell/search';

/** An indexing outcome as the job's summary, without the error object. */
export function indexResultSummary(result: IndexSourceResult): JsonObject {
  switch (result.status) {
    case 'skipped':
      return { status: result.status, reason: result.reason };
    case 'indexed':
      return {
        status: result.status,
        reason: result.reason,
        chunks: result.chunkCount,
        removed: result.removed,
      };
    case 'empty':
      return { status: result.status, reason: result.reason, removed: result.removed };
    case 'failed':
      return {
        status: result.status,
        reason: result.reason,
        failure: result.failure,
        error: result.error.message.slice(0, 500),
        removed: result.removed,
      };
  }
}
