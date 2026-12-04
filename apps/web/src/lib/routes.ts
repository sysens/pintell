import { canonicalTenderSlug, type TenderTool } from './tenders/tender-slug';

function segment(value: string): string {
  return encodeURIComponent(value);
}

/**
 * Every internal address, without the `/<locale>` prefix: pass them to the
 * `Link`, `redirect` and `useRouter` from `@/i18n/navigation`, which add it.
 * Member pages marked "member" are built on top of this foundation; their
 * addresses are fixed here so entry points can link to them already.
 */
export const routes = {
  home: '/',
  tenders: '/tenders',
  tender: (id: string, title: string | null): string =>
    `/tenders/${segment(id)}/${canonicalTenderSlug(title)}`,
  tenderById: (id: string): string => `/tenders/${segment(id)}`,
  /** member: compliance check, similar awards, experts, ToR letter, JV partners of one tender. */
  tenderTool: (id: string, tool: TenderTool): string => `/tenders/${segment(id)}/${tool}`,
  awards: '/awards',
  companies: '/companies',
  company: (slug: string): string => `/companies/${segment(slug)}`,
  teamLeads: '/team-leads',
  teamLead: (slug: string): string => `/team-leads/${segment(slug)}`,
  project: (id: string): string => `/projects/${segment(id)}`,
  /** member: a tender's or a project's risk radar as an Excel file (route handlers, not pages). */
  tenderRadarReport: (id: string): string => `/tenders/${segment(id)}/radar-report`,
  projectRadarReport: (id: string): string => `/projects/${segment(id)}/radar-report`,
  pricing: '/pricing',
  about: '/about',
  terms: '/legal/terms',
  privacy: '/legal/privacy',
  dataSources: '/legal/data-sources',
  signIn: '/sign-in',
  signUp: '/sign-up',
  onboarding: '/onboarding',
  /** Every sign-in passes here: members go on, unconfirmed organizations are signed out. */
  accessCheck: '/access-check',
  /** member: the account's dashboard, where a confirmed sign-in lands by default. */
  dashboard: '/dashboard',
  /** member */
  search: '/search',
  /** member */
  chat: '/chat',
  /** member */
  experts: '/experts',
  /** member: tender documents of the organization's own, read for the experts they ask for. */
  expertSearches: '/experts/searches',
  expertSearch: (id: string): string => `/experts/searches/${segment(id)}`,
  /** member */
  profile: '/profile',
  /** member */
  savedSearches: '/saved-searches',
  /** member */
  notifications: '/notifications',
  /** member */
  organization: '/organization',
  /** member */
  recommendations: '/recommendations',
} as const;
