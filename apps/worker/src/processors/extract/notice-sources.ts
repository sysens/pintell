import { type DocumentCandidate, selectNoticeDocuments } from '@pintell/ai/extraction';
import { type ComplianceDocumentRules, DEFAULT_COMPLIANCE_RULES } from '@pintell/domain/compliance';
import type { ExtractionLayer } from '@pintell/contracts';
import {
  type EstablishedSeeds,
  type ExtractionDocument,
  establishedSeeds,
  namesQualificationCriteria,
} from '@pintell/domain/compliance';
import { canonicalLines } from '@pintell/domain/text';

import type { KeyRow, LinkedDocument } from './extraction-store.js';

export interface DocumentChoice {
  /** At most three and the qualification criteria, best first, as the model reads them (`canonicalLines`). */
  readonly documents: ExtractionDocument[];
  /** Linked documents the harvester's verdict rules out (not fetched, a scan, a cover page). */
  readonly refused: number;
  /** Readable documents left out by the per-notice cap. */
  readonly overCap: number;
}

/**
 * The mirrored documents L3 reads for a notice. The text is canonicalised
 * once here, line by line (`canonicalLines`): the model sees a table's rows,
 * and every quote it copies is still checkable by the same exact match the
 * viewer highlights with, since the check canonicalises the whole.
 */
export function chooseDocuments(
  linked: readonly LinkedDocument[],
  rules: ComplianceDocumentRules = DEFAULT_COMPLIANCE_RULES,
): DocumentChoice {
  const urls = new Map(linked.map((document) => [document.id, document.url]));
  const candidates: DocumentCandidate[] = linked.map((document) => ({
    id: document.id,
    kind: document.kind,
    status: document.status,
    text: canonicalLines(document.text),
    names: document.names ?? [],
  }));
  const selection = selectNoticeDocuments(candidates, rules);
  return {
    documents: selection.selected.map((document) => ({
      id: document.id,
      kind: document.kind,
      // A captured file has no URL; its id is as stable an order key.
      url: urls.get(document.id) ?? document.id,
      text: document.text,
      // Read besides the three (`readingOrder`), so the run does not cut it.
      qualificationCriteria: namesQualificationCriteria(document.names ?? []),
    })),
    refused: selection.refused.length,
    overCap: selection.skipped.length,
  };
}

/**
 * Keys a pass may skip: those established by stored public rows of layers it
 * does not re-run. Rows of the layers it re-runs are about to be replaced, so
 * seeding with them would leave the replacement without those keys. Keys the
 * rules read are kept apart: the notice layer skips them, a document does not.
 */
export function seedKeysFor(
  rows: readonly KeyRow[],
  rerun: readonly ExtractionLayer[],
): EstablishedSeeds {
  return establishedSeeds(rows.filter((row) => !rerun.includes(row.layer)));
}
