import type {
  CategorySource,
  DocumentKind,
  DocumentStatus,
  MirrorRunStatus,
  NoticeProvenance,
  OpportunityKind,
  TenderCategory,
} from '@pintell/contracts';
import type {
  awardBidders,
  contractAwards,
  documents,
  fxRates,
  notices,
  projectDocuments,
  projects,
  sanctionsEntries,
  syncRuns,
  teamLeads,
} from '@pintell/db/schema';

// The mirror's persistence ports (docs/MIRROR.md). Reads are the local state a
// change is planned against; writes take the planned rows. The Drizzle store
// implements both; tests use an in-memory one, so every decision is tested
// without a database.

export type NoticeInsert = typeof notices.$inferInsert;
export type NoticeUpdate = Omit<NoticeInsert, 'id' | 'source' | 'createdAt'>;
export type DocumentInsert = typeof documents.$inferInsert;
export type DocumentUpdate = Partial<Omit<DocumentInsert, 'id' | 'createdAt'>>;
export type ProjectInsert = typeof projects.$inferInsert;
export type ProjectDocumentInsert = typeof projectDocuments.$inferInsert;
export type TeamLeadInsert = typeof teamLeads.$inferInsert;
export type AwardInsert = typeof contractAwards.$inferInsert;
export type BidderInsert = Omit<typeof awardBidders.$inferInsert, 'id'>;
export type FxRateInsert = typeof fxRates.$inferInsert;
export type SanctionInsert = typeof sanctionsEntries.$inferInsert;
export type SyncRunInsert = typeof syncRuns.$inferInsert;

/** What the mirror needs to know about a stored notice. */
export interface LocalNotice {
  readonly id: string;
  readonly provenance: NoticeProvenance;
  readonly categorySource: CategorySource | null;
  readonly category: TenderCategory;
  readonly contentChangedAt: Date;
  readonly title: string | null;
  readonly noticeType: string | null;
  readonly noticeStatus: string | null;
  readonly noticeDate: string | null;
  readonly deadlineAt: Date | null;
  readonly country: string | null;
  readonly opportunityKind: OpportunityKind;
}

/** A stored public document (never an organization's upload: those are not candidates). */
export interface LocalDocument {
  readonly id: string;
  readonly ifiId: string | null;
  readonly url: string | null;
  readonly sha256: string | null;
  readonly storageKey: string | null;
  readonly status: DocumentStatus;
  readonly kind: DocumentKind;
  readonly textChars: number;
  /** A `document_texts` row exists. */
  readonly hasText: boolean;
}

/** How a feed document was matched to a stored row, strongest first. */
export type DocumentMatch = 'ifi_id' | 'id' | 'url' | 'sha256';

export interface ResolvedDocument {
  readonly local: LocalDocument;
  readonly matchedBy: DocumentMatch;
}

/** What identifies a feed document locally: its aggregator id, URL hash and bytes. */
export interface DocumentRef {
  readonly ifiId: string;
  readonly urlHash: string | null;
  readonly sha256: string | null;
}

/** One stored link of a notice to a document. */
export interface LocalLink {
  readonly documentId: string;
  readonly kind: DocumentKind;
  readonly linkText: string | null;
  /**
   * A public, non-operator document: the feed may take this link away. An
   * organization's upload or an operator's console upload never is.
   */
  readonly removable: boolean;
  /** How a person recognises the document in a discrepancy: its URL, digest or id. */
  readonly label: string;
}

export interface LocalProject {
  readonly id: string;
  readonly name: string | null;
  readonly status: string | null;
  readonly country: string | null;
  readonly closingDate: string | null;
  readonly teamLeadSlugs: readonly string[];
  readonly documentIds: readonly string[];
}

export interface LocalTeamLead {
  readonly slug: string;
  readonly name: string;
  readonly title: string | null;
  /** Paid enrichment (e-mail, summary) was recorded: worth keeping. */
  readonly enriched: boolean;
}

export interface LocalAward {
  readonly noticeId: string;
  readonly awardDate: string | null;
  readonly contractPrice: string | null;
  readonly supplierNameKey: string | null;
  readonly bidders: number;
}

export interface LinkWrite {
  readonly documentId: string;
  readonly kind: DocumentKind;
  readonly linkText: string | null;
}

/** The text and PDF line index of one document, replaced whole. */
export interface DocumentTextWrite {
  readonly text: string;
  readonly truncated: boolean;
  readonly spans: readonly {
    readonly spanId: string;
    readonly page: number;
    readonly ordinal: number;
    readonly text: string;
    readonly x0: number;
    readonly top: number;
    readonly x1: number;
    readonly bottom: number;
    readonly pageWidth: number;
    readonly pageHeight: number;
  }[];
}

export interface MirrorReads {
  notices(ids: readonly string[]): Promise<ReadonlyMap<string, LocalNotice>>;
  /** Keyed by aggregator id; a ref without a public match is absent. */
  resolveDocuments(refs: readonly DocumentRef[]): Promise<ReadonlyMap<string, ResolvedDocument>>;
  /** The public row that holds this URL hash, whichever aggregator id it is mapped to. */
  documentHoldingUrl(urlHash: string): Promise<string | null>;
  noticeLinks(noticeId: string): Promise<readonly LocalLink[]>;
  /** For each notice, the product tables that reference it (empty: none). */
  noticeReferences(ids: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>;
  documentReferences(ids: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>>;
  projects(ids: readonly string[]): Promise<ReadonlyMap<string, LocalProject>>;
  teamLeads(slugs: readonly string[]): Promise<ReadonlyMap<string, LocalTeamLead>>;
  awards(noticeIds: readonly string[]): Promise<ReadonlyMap<string, LocalAward>>;
  /** Keyed `<currency>:<date>`, the feed's id; the value is the stored rate. */
  fxRates(ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /**
   * Which of `keys` (`<source>:<name key>`) a stored sanction has. Compared by
   * name, not id: each side issues new ids every time it reloads a list.
   */
  sanctionKeys(keys: readonly string[]): Promise<ReadonlySet<string>>;
  /** Source → the stored logo's SHA-256. */
  sourceLogos(): Promise<ReadonlyMap<string, string>>;
}

export interface MirrorWrites {
  insertNotice(row: NoticeInsert): Promise<void>;
  updateNotice(id: string, set: NoticeUpdate): Promise<void>;
  markNoticeDeleted(id: string, at: Date): Promise<void>;
  deleteNotice(id: string): Promise<void>;
  /** False when a stored row already holds its id, URL hash or source key: nothing was written. */
  insertDocument(row: DocumentInsert): Promise<boolean>;
  updateDocument(id: string, set: DocumentUpdate): Promise<void>;
  replaceDocumentText(id: string, text: DocumentTextWrite | null, at: Date): Promise<void>;
  deleteDocument(id: string): Promise<void>;
  /** Adds or updates `upsert` and removes the links to `remove`. */
  writeLinks(
    noticeId: string,
    upsert: readonly LinkWrite[],
    remove: readonly string[],
  ): Promise<void>;
  upsertTeamLeads(rows: readonly TeamLeadInsert[]): Promise<void>;
  deleteTeamLead(slug: string): Promise<void>;
  upsertProject(
    row: ProjectInsert,
    documents: readonly ProjectDocumentInsert[],
    teamLeads: readonly { readonly slug: string; readonly position: number }[],
  ): Promise<void>;
  deleteProject(id: string): Promise<void>;
  upsertAward(row: AwardInsert, bidders: readonly BidderInsert[]): Promise<void>;
  deleteAward(noticeId: string): Promise<void>;
  upsertFxRate(row: FxRateInsert): Promise<void>;
  deleteFxRate(currency: string, date: string): Promise<void>;
  upsertSanction(row: SanctionInsert): Promise<void>;
  deleteSanction(id: string): Promise<void>;
  upsertSyncRun(row: SyncRunInsert): Promise<void>;
  deleteSyncRun(id: string): Promise<void>;
  /** Notices naming no sector of their own take their project's (`inheritProjectSectors`). */
  inheritSectors(scope: {
    readonly noticeIds: readonly string[];
    readonly projectIds: readonly string[];
  }): Promise<void>;
  saveCursor(position: FeedPosition): Promise<void>;
  saveSeed(seed: SeedProgress | null): Promise<void>;
  /** What a batch kept or could not apply, committed with the batch and its cursor. */
  writeDiscrepancies(found: readonly Discrepancy[], at: Date): Promise<void>;
}

export type MirrorTx = MirrorReads & MirrorWrites;

export const SEED_PHASES = ['notices', 'projects', 'awards', 'fx_rates', 'sanctions'] as const;
export type SeedPhase = (typeof SEED_PHASES)[number];

/** Where the feed was left; `caughtUpAt` only when the page read was the last. */
export interface FeedPosition {
  readonly cursor: string;
  readonly mode: 'shadow' | 'write';
  readonly appliedSeq: string | null;
  readonly caughtUpAt?: Date;
  readonly seededAt?: Date;
}

export interface SeedProgress {
  readonly phase: SeedPhase;
  readonly listCursor: string | null;
  readonly headCursor: string;
  readonly headSeq: string;
  readonly since: Date | null;
  readonly startedAt: Date;
}

export interface MirrorState {
  readonly cursor: string | null;
  readonly cursorMode: 'shadow' | 'write' | null;
  readonly appliedSeq: string | null;
  readonly caughtUpAt: Date | null;
  readonly seededAt: Date | null;
  readonly seed: SeedProgress | null;
}

/** One difference shadow mode found (values already shortened for display). */
export interface Discrepancy {
  readonly entity: string;
  readonly entityId: string;
  readonly field: string;
  readonly local: string | null;
  readonly feed: string | null;
  readonly seq: string | null;
}

export interface EntityKey {
  readonly entity: string;
  readonly entityId: string;
}

export interface RunRecord {
  readonly at: Date;
  readonly status: MirrorRunStatus;
  readonly durationMs: number;
  readonly events: number;
  readonly applied: number;
  readonly compared: number;
  readonly discrepancies: number;
  readonly error: string | null;
}

export abstract class MirrorStore {
  abstract state(): Promise<MirrorState>;
  abstract reads(): MirrorReads;
  /** Applies a batch and its cursor atomically: a crash replays the batch, never skips it. */
  abstract transaction<T>(work: (tx: MirrorTx) => Promise<T>): Promise<T>;
  /** Shadow mode: the cursor moves after the comparison, outside any write. */
  abstract saveCursor(position: FeedPosition): Promise<void>;
  /** Upserts what was found and drops what the compared entities no longer differ in. */
  abstract recordDiscrepancies(
    found: readonly Discrepancy[],
    compared: readonly EntityKey[],
    at: Date,
  ): Promise<void>;
  abstract recordRun(run: RunRecord): Promise<void>;
  /** Of `documentIds`, those an open opportunity in `countries` links (null: any country). */
  abstract focusDocuments(
    documentIds: readonly string[],
    now: Date,
    countries: readonly string[] | null,
  ): Promise<string[]>;
  /** The radar's runs: WB projects of written notices or projects, and notices naming none. */
  abstract radarTargets(
    written: Readonly<Record<'noticeIds' | 'projectIds', readonly string[]>>,
  ): Promise<{ projectIds: string[]; noticeIds: string[] }>;
}
