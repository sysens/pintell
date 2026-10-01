import { commonEn } from './messages/common/en.js';
import { countriesEn } from './messages/countries/en.js';
import { enumsEn } from './messages/enums/en.js';
import { errorsEn } from './messages/errors/en.js';
import { webAuthEn } from './messages/web-auth/en.js';
import { webAwardsEn } from './messages/web-awards/en.js';
import { webCompaniesEn } from './messages/web-companies/en.js';
import { webHomeEn } from './messages/web-home/en.js';
import { webLayoutEn } from './messages/web-layout/en.js';
import { webLegalEn } from './messages/web-legal/en.js';
import { webPagesEn } from './messages/web-pages/en.js';
import { webTendersEn } from './messages/web-tenders/en.js';
import { consoleLayoutEn } from './messages/console-layout/en.js';
import { consoleDashboardEn } from './messages/console-dashboard/en.js';
import { consoleOrganizationsEn } from './messages/console-organizations/en.js';
import { consoleIngestionEn } from './messages/console-ingestion/en.js';
import { consoleSystemEn } from './messages/console-system/en.js';
import { consoleExpertsEn } from './messages/console-experts/en.js';
import { consoleExpertFormEn } from './messages/console-expert-form/en.js';
import { consoleNoticeFormEn } from './messages/console-notice-form/en.js';
import { consolePipelineEn } from './messages/console-pipeline/en.js';
import { consoleReviewEn } from './messages/console-review/en.js';
import { consoleAccessEn } from './messages/console-access/en.js';
import { consoleAuditEn } from './messages/console-audit/en.js';
import { webComplianceEn } from './messages/web-compliance/en.js';
import { webChatEn } from './messages/web-chat/en.js';
import { webSearchEn } from './messages/web-search/en.js';
import { webProfileEn } from './messages/web-profile/en.js';
import { webExpertsEn } from './messages/web-experts/en.js';
import { webAlertsEn } from './messages/web-alerts/en.js';
import { webOrganizationEn } from './messages/web-organization/en.js';
import { webRecommendationsEn } from './messages/web-recommendations/en.js';
import { webDashboardEn } from './messages/web-dashboard/en.js';
import type { LocaleMessages } from './types.js';

/**
 * The English catalogue, one entry per namespace. It is canonical: its key
 * set defines what every other locale must provide. New namespaces are
 * registered here and in `catalogues.ts` (see README.md).
 */
export const CANONICAL_MESSAGES = {
  common: commonEn,
  errors: errorsEn,
  enums: enumsEn,
  countries: countriesEn,
  webLayout: webLayoutEn,
  webHome: webHomeEn,
  webTenders: webTendersEn,
  webAwards: webAwardsEn,
  webCompanies: webCompaniesEn,
  webAuth: webAuthEn,
  webPages: webPagesEn,
  webLegal: webLegalEn,
  consoleLayout: consoleLayoutEn,
  consoleDashboard: consoleDashboardEn,
  consoleOrganizations: consoleOrganizationsEn,
  consoleIngestion: consoleIngestionEn,
  consoleSystem: consoleSystemEn,
  consoleExperts: consoleExpertsEn,
  consoleExpertForm: consoleExpertFormEn,
  consoleNoticeForm: consoleNoticeFormEn,
  consolePipeline: consolePipelineEn,
  consoleReview: consoleReviewEn,
  consoleAccess: consoleAccessEn,
  consoleAudit: consoleAuditEn,
  webCompliance: webComplianceEn,
  webChat: webChatEn,
  webSearch: webSearchEn,
  webProfile: webProfileEn,
  webExperts: webExpertsEn,
  webAlerts: webAlertsEn,
  webOrganization: webOrganizationEn,
  webRecommendations: webRecommendationsEn,
  webDashboard: webDashboardEn,
} as const;

export type Namespace = keyof typeof CANONICAL_MESSAGES;

export const NAMESPACES = [
  'common',
  'errors',
  'enums',
  'countries',
  'webLayout',
  'webHome',
  'webTenders',
  'webAwards',
  'webCompanies',
  'webAuth',
  'webPages',
  'webLegal',
  'consoleLayout',
  'consoleDashboard',
  'consoleOrganizations',
  'consoleIngestion',
  'consoleSystem',
  'consoleExperts',
  'consoleExpertForm',
  'consoleNoticeForm',
  'consolePipeline',
  'consoleReview',
  'consoleAccess',
  'consoleAudit',
  'webCompliance',
  'webChat',
  'webSearch',
  'webProfile',
  'webExperts',
  'webAlerts',
  'webOrganization',
  'webRecommendations',
  'webDashboard',
] as const satisfies readonly Namespace[];

/** The shape one namespace must have in every locale. */
export type Messages<N extends Namespace> = LocaleMessages<(typeof CANONICAL_MESSAGES)[N]>;

/**
 * The full catalogue of one locale, and the type to register with next-intl
 * (`AppConfig['Messages']`). Leaves are `string`, not English literals:
 * next-intl types `messages` as a deep partial of this type, so literal
 * English leaves would reject the Uzbek and Russian catalogues. Keys are
 * fully checked; ICU arguments are kept identical across locales by tests.
 */
export type AppMessages = LocaleMessages<typeof CANONICAL_MESSAGES>;
