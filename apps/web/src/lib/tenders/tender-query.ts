import type {
  ConsultingAudience,
  ConsultingSubcategory,
  FilterMatch,
  NoticeSource,
  RadarLevelFilter,
  Sector,
  TenderCategory,
  TenderEligibility,
  TenderSort,
  TenderStage,
  TenderStatus,
  TenderView,
} from '@pintell/contracts';

/**
 * The tender list state, as the URL carries it. Parameter names are the API's
 * own (`?country=Uzbekistan&country=Tajikistan&stage=open&page=2`), so a list
 * URL maps one-to-one onto `GET /v1/tenders`.
 */
export interface TenderQuery {
  /**
   * A named list (`forecasting`, `job_board`) in place of the feed or the
   * archive; the API applies its own filters.
   */
  view?: TenderView;
  q?: string;
  country: string[];
  /** How `country` matches a notice filed under several countries; absent means `any`. */
  countryMatch?: FilterMatch;
  countryGroup?: string;
  source: NoticeSource[];
  category: TenderCategory[];
  subcategory: ConsultingSubcategory[];
  audience?: ConsultingAudience;
  /** Pintell sector keys. */
  sector: Sector[];
  /** How `sector` matches; absent means `any`. */
  sectorMatch?: FilterMatch;
  noticeType: string[];
  procurementMethod: string[];
  stage: TenderStage[];
  /** Where the opportunity stands, from pipeline project to award; the values combine with OR. */
  status: TenderStatus[];
  /** Who may respond: a firm or an individual consultant. */
  eligibility?: TenderEligibility;
  /** Tenders the risk radar flagged at least this seriously. */
  radar?: RadarLevelFilter;
  /** Notice languages, as the `languages` facet names them. */
  language: string[];
  /** Contracting authorities, as `GET /v1/tenders/authorities` names them. */
  authority: string[];
  deadlineFrom?: string;
  deadlineTo?: string;
  publishedFrom?: string;
  publishedTo?: string;
  /** Notices whose content changed on or after this day. */
  modifiedFrom?: string;
  /** The notice's own budget in USD; a notice without one never matches. */
  budgetMin?: number;
  budgetMax?: number;
  projectId?: string;
  hasDocuments?: boolean;
  /**
   * The actionable feed, the default view (legacy `focus`): open opportunities
   * in the focus region. `false` is the whole archive (`?focus=false`) and
   * every named view.
   */
  focus: boolean;
  /** Exactly these tenders (a notification's matches). */
  noticeId: string[];
  countryContains?: string;
  noticeStatus?: string;
  hasDeadline?: boolean;
  hasProject?: boolean;
  projectTeamLead?: string;
  projectStatus?: string;
  projectAgency?: string;
  projectAmountMin?: number;
  projectAmountMax?: number;
  sort?: TenderSort;
  page: number;
}

export const EMPTY_TENDER_QUERY: TenderQuery = {
  country: [],
  source: [],
  category: [],
  subcategory: [],
  sector: [],
  noticeType: [],
  procurementMethod: [],
  stage: [],
  status: [],
  language: [],
  authority: [],
  focus: true,
  noticeId: [],
  page: 1,
};
