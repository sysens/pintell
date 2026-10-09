import type { JsonObject } from '@pintell/contracts';

import type { ErrorReporter } from '../../infra/error-reporter.js';
import type { JobContext } from '../../runtime/handler.js';
import type { LayerFailure } from './layer-runners.js';
import type { RunWrite } from './run-write.js';

/** What a finished pass reports back to the console. */
export function passSummary(runId: string, write: RunWrite): JsonObject {
  return {
    runId,
    status: write.run.status,
    layers: write.run.layers.join(','),
    requirements: write.rows.requirements.length,
    verified: write.rows.requirements.filter((row) => row.grounding === 'verified').length,
    experts: write.rows.experts.length,
    evaluationCriteria: write.rows.criteria.length,
    requiredDocuments: write.rows.requiredDocuments.length,
    summary: write.summary !== null,
    tenderRules: write.tenderRules !== null,
    costUsd: write.run.costUsd,
    error: write.run.error,
  };
}

/**
 * The error-tracker callback of one pass: a model failure a retry will not
 * fix (a refused request, a rejected key, a broken answer) is reported with
 * the layer, the reason and the notice, so a prompt or schema regression is
 * seen the day it ships rather than in a monthly grounding report.
 */
export function layerAlerts(
  reporter: ErrorReporter,
  noticeId: string,
  context: JobContext,
): (failure: LayerFailure) => void {
  return (failure) => {
    const error = new Error(`${failure.layer} ${failure.reason}: ${failure.message}`);
    error.name = 'ExtractionLayerFailure';
    context.log.error({ noticeId, ...failure }, 'extraction layer failed');
    reporter.captureError(error, {
      queue: context.queue,
      layer: failure.layer,
      reason: failure.reason,
      noticeId,
    });
  };
}
