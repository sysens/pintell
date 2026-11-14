import { ingestionActionsEn } from './actions.en.js';
import { ingestionMirrorEn } from './mirror.en.js';
import { ingestionOperationsEn } from './operations.en.js';
import { ingestionRunsEn } from './runs.en.js';

/**
 * Operator console: sync runs, archive backfill, manual pipeline runs and pipeline
 * operations (module `ingestion`). Split into screen files to stay readable; each part
 * is checked on its own in uz and ru.
 */
export const consoleIngestionEn = {
  ...ingestionRunsEn,
  ...ingestionActionsEn,
  ...ingestionOperationsEn,
  ...ingestionMirrorEn,
} as const;
