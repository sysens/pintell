import type { JobName } from './types.js';

/**
 * Pintell's own aggregation of public bank data: the work the IFI Aggregator
 * now does (its DESIGN §2, "Moves here from Pintell"). `INGEST_ENABLED=false`
 * stops their schedules and makes the worker skip them, which is what the
 * mirror's write mode requires (docs/MIRROR.md): two writers of the same rows
 * would undo each other.
 *
 * Not listed, because Pintell still owns them: `refresh-source-logos` (the
 * aggregator serves logo metadata but not the bytes), `fetch-document` (also
 * reads the URLs a vendor submits and an operator's manual-notice links),
 * `classify` (it never overwrites the feed's rules, only escalates to a model),
 * and `capture-ebrd-files` (it writes no notice, only links to a mirrored EBRD
 * notice the section files the aggregator cannot reach behind ECEPP's sign-in).
 */
export const AGGREGATE_JOBS: ReadonlySet<JobName> = new Set<JobName>([
  'sync-worldbank',
  'sync-worldbank-pipeline',
  'sync-adb',
  'sync-ebrd',
  'sync-aiib',
  'backfill-slice',
  'sync-project',
  'refresh-fx',
  'refresh-sanctions',
  'discover-links',
  'parse-awards',
  'sync-projects',
]);
