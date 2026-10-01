import type {
  BudgetType,
  ConsultingAudience,
  DocumentKind,
  JsonValue,
  Money,
  NoticeSource,
  OpportunityDetails,
  OpportunityKind,
  Sector,
  TenderCategory,
} from '@pintell/contracts';

import type { UpstreamFailure } from './errors.js';

/** How a notice's people can be reached, as the notice itself states it. Blank = not stated. */
export interface SourceContact {
  readonly name: string;
  readonly organization: string;
  readonly email: string;
  readonly phone: string;
  readonly address: string;
  readonly country: string;
  readonly webUrl: string;
}

/**
 * A file or web page the notice says it carries, with the role it plays.
 * `url` is null when the file is only reachable through a signed form post
 * (ADB): such a file is downloaded inside the source's session and handed to
 * the host as a `CapturedFile`, identified by `sourceKey`.
 */
export interface SourceAttachment {
  readonly title: string;
  readonly description: string;
  readonly url: string | null;
  readonly kind: DocumentKind;
  /** The source's own identity for a captured file; null for a public URL. */
  readonly sourceKey: string | null;
  /** The version the source states for the file (its last-updated date), when any. */
  readonly version: string | null;
}

/** A file downloaded inside the source's session, handed over as soon as it is read. */
export interface CapturedFile {
  readonly noticeId: string;
  readonly attachment: SourceAttachment & { readonly sourceKey: string };
  readonly bytes: Uint8Array;
  readonly contentType: string;
  /** The name the source served the file under, when it gave one. */
  readonly filename: string | null;
}

/**
 * Where captured files go, and what is already held: the host stores each
 * file (the walk keeps no bytes), and a file whose stored version matches the
 * source's is not downloaded again.
 */
export interface CapturedFileStore {
  readonly save: (file: CapturedFile) => Promise<void>;
  /** Source key → stored version, for the files already held for this notice. */
  readonly versions: (noticeId: string) => Promise<ReadonlyMap<string, string | null>>;
}

/**
 * The universal opportunity facts a notice states (docs/ARCHITECTURE.md,
 * "Universal opportunity model"). Sectors are Pintell keys mapped by the
 * adapter from the bank's own labels, which are kept beside them.
 */
export interface SourceOpportunity {
  readonly kind: OpportunityKind;
  readonly sectorLabels: readonly string[];
  readonly sectors: readonly Sector[];
  readonly budgetType: BudgetType | null;
  /** Null when the source states none of the structured facts. */
  readonly details: OpportunityDetails | null;
}

/** A category the source states outright, with the reason, for the classifier to weigh. */
export interface CategoryHint {
  readonly category: TenderCategory;
  readonly rationale: string;
}

/**
 * One upstream notice, normalised to plain facts and nothing more.
 *
 * Deliberately raw where the domain has a policy to apply: the deadline stays a
 * calendar date plus the clock text the source printed plus the zone the source
 * says it uses — resolving that to an instant, classifying the notice and
 * sanitising its body are the worker's job, done with `@pintell/domain`.
 */
export interface SourceNotice {
  /** `OP00458234` (World Bank, as published), `ADB-CSRN-<n>`, `EBRD-<n>`. */
  readonly id: string;
  readonly source: NoticeSource;
  /**
   * The shared opportunity wording where the source maps onto it
   * (`OPPORTUNITY_NOTICE_TYPES`); otherwise the source's own label, which keeps
   * awards and general notices out of the actionable feed.
   */
  readonly noticeType: string;
  readonly noticeStatus: string;
  readonly language: string;
  /** What a reader sees as the headline. */
  readonly title: string;
  /** The procurement's own one-line description (World Bank `bid_description`). */
  readonly description: string;
  /** Publication date, `YYYY-MM-DD`. */
  readonly noticeDate: string | null;
  /** World Bank `submission_date` as a UTC instant (ISO 8601); null elsewhere. */
  readonly submissionDate: string | null;
  /** Closing date as printed, `YYYY-MM-DD` in the zone the notice is written in. */
  readonly deadlineDate: string | null;
  /** The closing clock exactly as printed (`17:00`, `11:59 PM`); blank when none. */
  readonly deadlineTimeRaw: string;
  /**
   * The IANA zone the source states its deadlines in (`Asia/Manila` for ADB,
   * `Europe/London` for EBRD). Null means "derive it from the country", which
   * is what the World Bank's per-borrower deadlines require.
   */
  readonly deadlineTimeZoneHint: string | null;
  /** Every country the notice is filed under; the first is `country`. */
  readonly countries: readonly string[];
  /** The primary country, or blank for a genuinely regional notice. */
  readonly country: string;
  /**
   * The source's own project number, the key of `projects`: World Bank ids are
   * mirrored from the projects API (see `linkableProjectId`), ADB `54045-001`
   * by the ADB walk itself (`SourceProject`); EBRD numbers are not mirrored.
   */
  readonly projectId: string;
  readonly projectName: string;
  readonly bidReference: string;
  readonly procurementGroup: string;
  readonly procurementMethodCode: string;
  readonly procurementMethodName: string;
  readonly contact: SourceContact;
  /** Raw, unsanitised HTML. The worker sanitises it before storage. */
  readonly bodyHtml: string;
  /**
   * The body as labelled plain-text lines, when the source publishes no body and
   * it was composed from fields (ADB, EBRD). Null when the body is upstream HTML.
   */
  readonly bodyText: string | null;
  /** A budget the notice states, in its own currency. Null when none is stated. */
  readonly estimatedValue: Money | null;
  readonly categoryHint: CategoryHint | null;
  readonly audienceHint: ConsultingAudience | null;
  readonly opportunity: SourceOpportunity;
  readonly attachments: readonly SourceAttachment[];
  /** The public page a reader should be sent to. Never a fabricated permalink. */
  readonly sourceUrl: string | null;
  /**
   * Hash of the listing row alone (ADB, EBRD): what the next run compares before
   * deciding whether the detail page is worth another request. Null for the
   * World Bank, whose whole record arrives in one response.
   */
  readonly listingHash: string | null;
  /** SHA-256 over everything read for this notice, key order ignored. */
  readonly contentHash: string;
  /** What the source sent, for audit. Its hash is `contentHash`. */
  readonly rawPayload: JsonValue;
}

/** What the worker must know about a stored row to decide whether to re-read its detail page. */
export interface StoredListingState {
  readonly listingHash: string;
  /** When the detail page behind this row was last read. */
  readonly detailFetchedAt: Date | null;
  readonly country: string;
  readonly countries: readonly string[];
  /** The bank's sector labels as stored, to correct them without a detail read. */
  readonly sectorLabels: readonly string[];
}

/** Reads the stored state of the given notice ids; absent ids are simply not in the map. */
export type ListingStateLookup = (
  ids: readonly string[],
) => Promise<ReadonlyMap<string, StoredListingState>>;

/** A stored notice whose countries moved without its listing row changing (ADB facet walk). */
export interface CountryCorrection {
  readonly id: string;
  readonly country: string;
  readonly countries: readonly string[];
}

/** A stored notice whose sectors moved without its listing row changing (a listing's sector filter). */
export interface SectorCorrection {
  readonly id: string;
  readonly sectorLabels: readonly string[];
  readonly sectors: readonly Sector[];
}

/** One unit of work for the worker: write these, leave those, fix the placement of the rest. */
export interface NoticeBatch {
  /**
   * Mapped notices whose detail was read this run. Plan them with
   * `planUpserts`; for a listing source (ADB, EBRD) record the read time on
   * every one of them — unchanged content included — or a stale refresh
   * repeats on every run.
   */
  readonly notices: readonly SourceNotice[];
  /** Ids whose listing row is unchanged and whose detail is fresh: nothing to write. */
  readonly unchangedIds: readonly string[];
  readonly countryCorrections: readonly CountryCorrection[];
  readonly sectorCorrections: readonly SectorCorrection[];
  /**
   * The parent projects as the notices read in this batch state them. A
   * lighter record than a project registry's: the host stores one only where
   * no richer mirror of that project exists yet.
   */
  readonly projects: readonly SourceProject[];
}

/**
 * How country names are brought to one spelling and which of them the product
 * focuses on. Supplied by the worker from `@pintell/domain`; the defaults make
 * this package usable (and testable) without it.
 */
export interface CountryContext {
  readonly canonicalCountry: (name: string) => string;
  readonly focusCountries: ReadonlySet<string>;
}

/** A document a bank publishes for a project: a link, fetched later if at all. */
export interface SourceProjectDocument {
  /** Stable per document: the bank's id, or a hash of the URL when it gives none. */
  readonly id: string;
  readonly title: string;
  readonly type: string;
  /** `YYYY-MM-DD`. */
  readonly date: string | null;
  readonly language: string;
  readonly url: string;
  /** Whether `url` is the file itself (a PDF) rather than a page about it. */
  readonly isFile: boolean;
}

/**
 * A project as an adapter mirrors it, whatever the bank: the parent of its
 * notices, keyed by the bank's own project number.
 */
export interface SourceProject {
  readonly id: string;
  readonly source: NoticeSource;
  readonly name: string;
  readonly description: string;
  readonly country: string;
  readonly status: string;
  readonly implementingAgency: string;
  /** The accountable bank officer, when the bank names one. */
  readonly officerName: string;
  readonly officerEmail: string;
  readonly sectorLabels: readonly string[];
  readonly sectors: readonly Sector[];
  /** `YYYY-MM-DD`. */
  readonly approvalDate: string | null;
  readonly closingDate: string | null;
  /** What the bank committed, in US dollars. */
  readonly commitmentUsd: number | null;
  readonly projectUrl: string;
  /** Null when the documents were not read, as opposed to read and none found. */
  readonly documents: readonly SourceProjectDocument[] | null;
}

/** A project due a mirror from its bank's registry: its number and where its notices are filed. */
export interface DueProject {
  readonly id: string;
  readonly country: string;
}

/**
 * One project's mirror. `project: null` is an answer — the registry does not
 * carry the project — distinct from a registry that could not be read.
 */
export type ProjectMirrorResult =
  | { readonly ok: true; readonly id: string; readonly project: SourceProject | null }
  | { readonly ok: false; readonly id: string; readonly error: UpstreamFailure };

/** A bank's machine-readable project registry (ADB: its IATI activity files). */
export interface ProjectRegistry {
  mirror(
    due: readonly DueProject[],
    options?: { readonly countries?: CountryContext; readonly signal?: AbortSignal },
  ): AsyncGenerator<ProjectMirrorResult>;
}
