import { z } from 'zod';

/**
 * Who funds a notice. The banks we mirror, plus `other` for a funder we do
 * not sync (a notice an operator entered by hand; its name is
 * `notices.funder_name`). `other` stays last: a new funder is added before
 * it, here and in the `notice_source` enum (`ALTER TYPE … ADD VALUE … BEFORE 'other'`).
 * `ungm` … `grantsgov` arrive only through the IFI Aggregator mirror (the
 * DevAid build of its contracts).
 */
export const NOTICE_SOURCES = [
  'worldbank',
  'adb',
  'ebrd',
  'aiib',
  'ungm',
  'isdb',
  'afdb',
  'ec',
  'ted',
  'iadb',
  'grantsgov',
  'other',
] as const;
export const noticeSourceSchema = z.enum(NOTICE_SOURCES);
export type NoticeSource = z.infer<typeof noticeSourceSchema>;

/**
 * The banks whose procurement systems we sync: every schedule, sync run,
 * freshness figure and logo is per synced source. `NOTICE_SOURCES` is the
 * wider list of funders a notice may name.
 */
export const SYNCED_SOURCES = [
  'worldbank',
  'adb',
  'ebrd',
  'aiib',
  'ungm',
  'isdb',
  'afdb',
  'ec',
  'ted',
  'iadb',
  'grantsgov',
] as const satisfies readonly NoticeSource[];
export const syncedSourceSchema = z.enum(SYNCED_SOURCES);
export type SyncedSource = z.infer<typeof syncedSourceSchema>;

export function isSyncedSource(source: NoticeSource): source is SyncedSource {
  return SYNCED_SOURCES.some((synced) => synced === source);
}

/**
 * The synced banks Pintell's own ingest reads (`packages/sources` adapters:
 * the sync jobs, the logo refresh). The others reach Pintell only through
 * the IFI Aggregator mirror, so there is no sync of ours to trigger for them.
 */
export const INGESTED_SOURCES = [
  'worldbank',
  'adb',
  'ebrd',
  'aiib',
] as const satisfies readonly SyncedSource[];
export const ingestedSourceSchema = z.enum(INGESTED_SOURCES);
export type IngestedSource = z.infer<typeof ingestedSourceSchema>;

/**
 * How a notice reached Pintell: read from a bank's feed, or entered by an
 * operator. A later sync of a manual notice keeps it `manual`.
 */
export const NOTICE_PROVENANCES = ['feed', 'manual'] as const;
export const noticeProvenanceSchema = z.enum(NOTICE_PROVENANCES);
export type NoticeProvenance = z.infer<typeof noticeProvenanceSchema>;

/** Direction of a tender. `unknown` is a real state: not classified yet. */
export const TENDER_CATEGORIES = [
  'construction',
  'consulting',
  'supply',
  'services',
  'it',
  'other',
  'unknown',
] as const;
export const tenderCategorySchema = z.enum(TENDER_CATEGORIES);
export type TenderCategory = z.infer<typeof tenderCategorySchema>;

/**
 * Who decided a notice's category. `manual` and `ai` are protected: the
 * periodic rules re-run never overwrites them (see domain/tenders/classification).
 */
export const CATEGORY_SOURCES = ['rules', 'ai', 'manual', 'agent'] as const;
export const categorySourceSchema = z.enum(CATEGORY_SOURCES);
export type CategorySource = z.infer<typeof categorySourceSchema>;

/** Sub-direction, only ever set when the category is `consulting`. */
export const CONSULTING_SUBCATEGORIES = [
  'engineering',
  'audit',
  'environment_social',
  'training',
  'research',
  'it_advisory',
  'legal_procurement',
  'management',
  'other',
] as const;
export const consultingSubcategorySchema = z.enum(CONSULTING_SUBCATEGORIES);
export type ConsultingSubcategory = z.infer<typeof consultingSubcategorySchema>;

/** Whether a consulting notice selects a firm or an individual. Null = not determined. */
export const CONSULTING_AUDIENCES = ['firm', 'individual'] as const;
export const consultingAudienceSchema = z.enum(CONSULTING_AUDIENCES);
export type ConsultingAudience = z.infer<typeof consultingAudienceSchema>;

/**
 * The banks' notice types a vendor can still respond to (World Bank, ADB,
 * EBRD, AIIB, and the console's manual notices). A prequalification invitation
 * is one of them: it has a deadline and it is the only way into the bidding
 * that follows, so reading it as informational hid works and EPC tenders from
 * the open list (5 of the World Bank's 671 open notices on 2026-11-26).
 */
export const BANK_OPPORTUNITY_NOTICE_TYPES = [
  'Request for Expression of Interest',
  'Invitation for Bids',
  'Invitation for Prequalification',
] as const;

/**
 * The solicitation types of the funders only the IFI Aggregator feed brings,
 * spelled as the feed sends them: each asks for bids, quotations, proposals,
 * expressions of interest or applications by its deadline. Until 2026-12-04
 * none was an opportunity, which kept 2,149 notices with a future deadline
 * out of every open list, reminder and document reading (86 of them in the
 * focus countries); notices sampled that day at UNGM, TED, the EC portal and
 * Grants.gov were open as the feed listed them.
 *
 * Not here: IsDB, whose feed type is the procurement method ("International
 * Competitive Bidding"), which its contract awards and general notices carry
 * too; and UNGM's "Not set".
 */
export const FUNDER_OPPORTUNITY_NOTICE_TYPES = [
  // UNGM
  'Request for quotation',
  'Request for proposal',
  'Invitation to bid',
  'Call for individual consultants',
  'Request for EOI',
  'Request for pre-qualification',
  'Request for information',
  'Call for implementing partners',
  'Grant support-call for proposal',
  // TED
  'Contract notice',
  'Contract notice (social and other services)',
  'Design contest notice',
  // IADB
  'Specific Procurement Notice',
  'Request for Expressions of Interest',
  'Request for Information',
  // AfDB (its French and English titles)
  'AMI',
  'EOI',
  'SPN',
  'AOI',
  'AAO',
  'IFB',
  // The EC Funding & Tenders portal
  'Call for proposals',
  'Cascade funding call',
  'Prize / other',
  // Grants.gov
  'Notice of funding opportunity',
] as const;

/**
 * The notice types a vendor or applicant can still respond to. Every other
 * type (awards, GPNs, addenda, cancellations) is informational.
 */
export const OPPORTUNITY_NOTICE_TYPES = [
  ...BANK_OPPORTUNITY_NOTICE_TYPES,
  ...FUNDER_OPPORTUNITY_NOTICE_TYPES,
] as const;

/**
 * Statuses of a call announced but not open yet (the EC portal's "Forecast"):
 * it is no opportunity until it opens, whatever its deadline. Compared
 * case-insensitively.
 */
export const NOT_YET_OPEN_NOTICE_STATUSES = ['forecast'] as const;

/**
 * Notice statuses with which the issuer ends an opportunity before its
 * deadline. The feed sends them when a complete walk of the bank's list finds
 * the notice closed, cancelled or gone (its lifecycle, live since 2026-11-29:
 * EBRD-47452136 was closed in ECEPP with a 7 Dec deadline). Compared
 * case-insensitively; every other status keeps its old meaning.
 */
export const ISSUER_CLOSED_NOTICE_STATUSES = ['closed', 'cancelled'] as const;

/** Where a tender sits in its lifecycle, derived from notice type, status + deadline. */
export const TENDER_STAGES = ['open', 'closed', 'awarded', 'information'] as const;
export const tenderStageSchema = z.enum(TENDER_STAGES);
export type TenderStage = z.infer<typeof tenderStageSchema>;

/** How a resolved deadline instant was derived. */
export const DEADLINE_PRECISIONS = ['exact', 'approximate_zone', 'end_of_day_utc'] as const;
export const deadlinePrecisionSchema = z.enum(DEADLINE_PRECISIONS);
export type DeadlinePrecision = z.infer<typeof deadlinePrecisionSchema>;

/** A bidder's role on a contract award. The three are never merged. */
export const BIDDER_ROLES = ['awarded', 'evaluated', 'rejected'] as const;
export const bidderRoleSchema = z.enum(BIDDER_ROLES);
export type BidderRole = z.infer<typeof bidderRoleSchema>;

/** Where a team lead's work e-mail came from. */
export const EMAIL_SOURCES = ['pattern', 'verified'] as const;
export const emailSourceSchema = z.enum(EMAIL_SOURCES);
export type EmailSource = z.infer<typeof emailSourceSchema>;

/** Strength of a contact entry: stated on the notice, the implementing body, or the Bank. */
export const CONTACT_TIERS = ['notice', 'body', 'bank'] as const;
export const contactTierSchema = z.enum(CONTACT_TIERS);
export type ContactTier = z.infer<typeof contactTierSchema>;
