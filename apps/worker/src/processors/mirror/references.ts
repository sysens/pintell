import {
  analysisRequests,
  chatConversations,
  complianceScores,
  contractAwards,
  declarations,
  documents,
  evaluationCriteria,
  expertPositions,
  extractionRuns,
  matchScores,
  noticeDocuments,
  notices,
  noticeSummaries,
  noticeTenderRules,
  requiredDocuments,
  requirements,
} from '@pintell/db/schema';
import { type AnyColumn, type SQL, sql } from 'drizzle-orm';

// Which product rows reference a notice or a document (docs/MIRROR.md,
// "Deletes"). Every table here has a foreign key that would cascade or set
// null on delete; the derived ones (links, chunks, indexed sources, award
// neighbours) are left out on purpose: they are rebuilt from what remains.

type Reference = readonly [name: string, test: (id: AnyColumn) => SQL];

const NOTICE_REFERENCES: readonly Reference[] = [
  [
    'requirements',
    (id) => sql`exists (select 1 from ${requirements} where ${requirements.noticeId} = ${id})`,
  ],
  [
    'extraction_runs',
    (id) => sql`exists (select 1 from ${extractionRuns} where ${extractionRuns.noticeId} = ${id})`,
  ],
  [
    'evaluation_criteria',
    (id) =>
      sql`exists (select 1 from ${evaluationCriteria} where ${evaluationCriteria.noticeId} = ${id})`,
  ],
  [
    'expert_positions',
    (id) =>
      sql`exists (select 1 from ${expertPositions} where ${expertPositions.noticeId} = ${id})`,
  ],
  [
    'required_documents',
    (id) =>
      sql`exists (select 1 from ${requiredDocuments} where ${requiredDocuments.noticeId} = ${id})`,
  ],
  [
    'notice_summaries',
    (id) =>
      sql`exists (select 1 from ${noticeSummaries} where ${noticeSummaries.noticeId} = ${id})`,
  ],
  [
    'declarations',
    (id) => sql`exists (select 1 from ${declarations} where ${declarations.noticeId} = ${id})`,
  ],
  [
    'compliance_scores',
    (id) =>
      sql`exists (select 1 from ${complianceScores} where ${complianceScores.noticeId} = ${id})`,
  ],
  [
    'match_scores',
    (id) => sql`exists (select 1 from ${matchScores} where ${matchScores.noticeId} = ${id})`,
  ],
  [
    'analysis_requests',
    (id) =>
      sql`exists (select 1 from ${analysisRequests} where ${analysisRequests.noticeId} = ${id})`,
  ],
  [
    'chat_conversations',
    (id) =>
      sql`exists (select 1 from ${chatConversations} where ${chatConversations.noticeId} = ${id})`,
  ],
  [
    'notice_tender_rules',
    (id) =>
      sql`exists (select 1 from ${noticeTenderRules} where ${noticeTenderRules.noticeId} = ${id})`,
  ],
  // A supplier website Pintell paid to look up lives on the award row, which cascades.
  [
    'contract_awards.supplier_website',
    (id) =>
      sql`exists (select 1 from ${contractAwards} where ${contractAwards.noticeId} = ${id} and ${contractAwards.supplierWebsite} is not null)`,
  ],
];

const DOCUMENT_REFERENCES: readonly Reference[] = [
  [
    'requirements',
    (id) =>
      sql`exists (select 1 from ${requirements} where ${requirements.sourceDocumentId} = ${id})`,
  ],
  [
    'evaluation_criteria',
    (id) =>
      sql`exists (select 1 from ${evaluationCriteria} where ${evaluationCriteria.sourceDocumentId} = ${id})`,
  ],
  [
    'expert_positions',
    (id) =>
      sql`exists (select 1 from ${expertPositions} where ${expertPositions.sourceDocumentId} = ${id})`,
  ],
  [
    'required_documents',
    (id) =>
      sql`exists (select 1 from ${requiredDocuments} where ${requiredDocuments.sourceDocumentId} = ${id})`,
  ],
  [
    'extraction_runs',
    (id) =>
      sql`exists (select 1 from ${extractionRuns} where ${extractionRuns.documentId} = ${id})`,
  ],
  // An operator's manual notice links what it links; the feed does not own that link.
  [
    'manual_notice_link',
    (id) =>
      sql`exists (select 1 from ${noticeDocuments} inner join ${notices} on ${notices.id} = ${noticeDocuments.noticeId} where ${noticeDocuments.documentId} = ${id} and ${notices.provenance} = 'manual')`,
  ],
];

/** `text[]` of the names whose test holds for the row's id, empty when none. */
function referencedBy(references: readonly Reference[], id: AnyColumn): SQL<string[]> {
  const cases = references.map(([name, test]) => sql`case when ${test(id)} then ${name} end`);
  return sql<string[]>`array_remove(array[${sql.join(cases, sql`, `)}]::text[], null)`;
}

export const noticeReferences = (): SQL<string[]> => referencedBy(NOTICE_REFERENCES, notices.id);
export const documentReferences = (): SQL<string[]> =>
  referencedBy(DOCUMENT_REFERENCES, documents.id);
