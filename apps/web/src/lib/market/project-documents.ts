import type { ProjectDocument } from '@pintell/contracts';

/**
 * A project's documents ordered by what a bidder needs (legacy
 * `groupDocuments`). The Bank's feed carries project documents, not tender
 * ones, ranging from the procurement plan to disbursement letters, and it
 * republishes living documents under the same title — one project holds 79
 * procurement plans that differ only by date. Shown flat, the current plan
 * drowns in its own history.
 */

/** Types a bidder opens to understand the work, in display order. */
const PRIMARY_TYPES = [
  'procurement plan',
  'project appraisal document',
  'project information document',
  'environmental and social review summary',
  'environmental and social management plan',
  'environmental and social management framework',
  'environmental and social commitment plan',
  'project paper',
  'stakeholder engagement plan',
] as const;

export interface GroupedDocuments {
  /** The current version of each document worth reading. */
  primary: ProjectDocument[];
  /** Older republications of the documents in `primary`, newest first. */
  revisions: ProjectDocument[];
  /** The administrative record: agreements, letters, minutes, audit reports. */
  secondary: ProjectDocument[];
}

/** Upstream joins several types with `;`; the first is the primary classification. */
function normalisedType(type: string | null): string {
  return (type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

/** Rank within the primary group; -1 when the document is not primary. */
function primaryRank(document: ProjectDocument): number {
  return PRIMARY_TYPES.findIndex((type) => type === normalisedType(document.type));
}

/** One document across its republications: same type, same title up to case and spacing. */
function revisionKey(document: ProjectDocument): string {
  const title = document.title.trim().toLowerCase().replace(/\s+/gu, ' ');
  return `${normalisedType(document.type)}::${title}`;
}

/** Newest first; undated documents last rather than first. */
function byDateDesc(left: ProjectDocument, right: ProjectDocument): number {
  return (right.date ?? '').localeCompare(left.date ?? '');
}

export function groupDocuments(documents: readonly ProjectDocument[]): GroupedDocuments {
  const candidates = documents.filter((document) => primaryRank(document) !== -1);
  const secondary = documents
    .filter((document) => primaryRank(document) === -1)
    .toSorted(byDateDesc);
  const seen = new Set<string>();
  const primary: ProjectDocument[] = [];
  const revisions: ProjectDocument[] = [];
  // Newest first, so the first sighting of each document is its current version.
  for (const document of candidates.toSorted(byDateDesc)) {
    const key = revisionKey(document);
    if (seen.has(key)) {
      revisions.push(document);
    } else {
      seen.add(key);
      primary.push(document);
    }
  }
  primary.sort((left, right) => primaryRank(left) - primaryRank(right) || byDateDesc(left, right));
  return { primary, revisions, secondary };
}
