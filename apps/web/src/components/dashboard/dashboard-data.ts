import type {
  AccountType,
  ActiveOrganization,
  RecommendationItem,
  SavedSearch,
  VendorProfile,
} from '@pintell/contracts';

/**
 * Everything the dashboard shows, read on the server. A part that could not be
 * read is null and its card says so; the rest of the page still renders.
 */
export interface DashboardData {
  accountType: AccountType;
  organization: ActiveOrganization;
  /** The signed-in person's name: the heading of an expert's dashboard. */
  personName: string | null;
  profile: VendorProfile | null;
  /** The top few recommendations; for an expert, individual assignments only. */
  recommendations: readonly RecommendationItem[] | null;
  savedSearches: readonly SavedSearch[] | null;
  unreadNotifications: number | null;
  /** A company's member count; null for an expert or when Clerk did not answer. */
  memberCount: number | null;
}

/** How many recommendations the dashboard lists before "All recommendations". */
export const DASHBOARD_RECOMMENDATIONS = 5;
