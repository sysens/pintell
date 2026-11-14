import type { DocumentKind, DocumentStatus, NoticeProvenance } from '@pintell/contracts';

import type {
  AwardInsert,
  BidderInsert,
  Discrepancy,
  DocumentInsert,
  DocumentTextWrite,
  FxRateInsert,
  MirrorState,
  NoticeInsert,
  ProjectDocumentInsert,
  ProjectInsert,
  RunRecord,
  SanctionInsert,
  SyncRunInsert,
  TeamLeadInsert,
} from '../store.js';

/** A stored notice: the inserted row plus what Pintell alone writes. */
export type NoticeRow = NoticeInsert & {
  provenance: NoticeProvenance;
  createdByUserId?: string | null;
};

/** A stored document: the inserted row plus the owner and storage Pintell manages. */
export type DocumentRow = DocumentInsert & {
  status: DocumentStatus;
  kind: DocumentKind;
  textChars: number;
  ownerOrganizationId?: string | null;
};

export interface LinkRow {
  readonly documentId: string;
  readonly kind: DocumentKind;
  readonly linkText: string | null;
}

export type TeamLeadRow = TeamLeadInsert & {
  email?: string | null;
  summary?: string | null;
};

export type AwardRow = AwardInsert & { supplierWebsite?: string | null };

/** Everything the in-memory mirror store holds; tests read and seed it directly. */
export interface MemoryData {
  notices: Map<string, NoticeRow>;
  documents: Map<string, DocumentRow>;
  texts: Map<string, DocumentTextWrite>;
  links: Map<string, LinkRow[]>;
  /** Product rows referencing a notice or a document id, as tests declare them. */
  references: Map<string, string[]>;
  projects: Map<string, ProjectInsert>;
  projectDocuments: Map<string, ProjectDocumentInsert[]>;
  projectTeamLeads: Map<string, { slug: string; position: number }[]>;
  teamLeads: Map<string, TeamLeadRow>;
  awards: Map<string, AwardRow>;
  bidders: Map<string, BidderInsert[]>;
  fxRates: Map<string, FxRateInsert>;
  sanctions: Map<string, SanctionInsert>;
  syncRuns: Map<string, SyncRunInsert>;
  logos: Map<string, string>;
  state: MirrorState;
  discrepancies: Map<string, Discrepancy>;
  runs: RunRecord[];
  /** Notice ids handed to sector inheritance, in call order. */
  inherited: string[];
}

export function emptyData(): MemoryData {
  return {
    notices: new Map(),
    documents: new Map(),
    texts: new Map(),
    links: new Map(),
    references: new Map(),
    projects: new Map(),
    projectDocuments: new Map(),
    projectTeamLeads: new Map(),
    teamLeads: new Map(),
    awards: new Map(),
    bidders: new Map(),
    fxRates: new Map(),
    sanctions: new Map(),
    syncRuns: new Map(),
    logos: new Map(),
    state: {
      cursor: null,
      cursorMode: null,
      appliedSeq: null,
      caughtUpAt: null,
      seededAt: null,
      seed: null,
    },
    discrepancies: new Map(),
    runs: [],
    inherited: [],
  };
}

export function discrepancyKey(item: {
  readonly entity: string;
  readonly entityId: string;
  readonly field: string;
}): string {
  return `${item.entity}|${item.entityId}|${item.field}`;
}
