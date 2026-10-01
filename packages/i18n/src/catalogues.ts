import type { Locale } from '@pintell/contracts';

import { type AppMessages, CANONICAL_MESSAGES, type Namespace } from './canonical.js';
import { consoleLayoutRu } from './messages/console-layout/ru.js';
import { consoleLayoutUz } from './messages/console-layout/uz.js';
import { consoleDashboardRu } from './messages/console-dashboard/ru.js';
import { consoleDashboardUz } from './messages/console-dashboard/uz.js';
import { consoleOrganizationsRu } from './messages/console-organizations/ru.js';
import { consoleOrganizationsUz } from './messages/console-organizations/uz.js';
import { consoleIngestionRu } from './messages/console-ingestion/ru.js';
import { consoleIngestionUz } from './messages/console-ingestion/uz.js';
import { consoleSystemRu } from './messages/console-system/ru.js';
import { consoleSystemUz } from './messages/console-system/uz.js';
import { consoleExpertsRu } from './messages/console-experts/ru.js';
import { consoleExpertsUz } from './messages/console-experts/uz.js';
import { consoleExpertFormRu } from './messages/console-expert-form/ru.js';
import { consoleExpertFormUz } from './messages/console-expert-form/uz.js';
import { consoleNoticeFormRu } from './messages/console-notice-form/ru.js';
import { consoleNoticeFormUz } from './messages/console-notice-form/uz.js';
import { consolePipelineRu } from './messages/console-pipeline/ru.js';
import { consolePipelineUz } from './messages/console-pipeline/uz.js';
import { consoleReviewRu } from './messages/console-review/ru.js';
import { consoleReviewUz } from './messages/console-review/uz.js';
import { consoleAccessRu } from './messages/console-access/ru.js';
import { consoleAccessUz } from './messages/console-access/uz.js';
import { consoleAuditRu } from './messages/console-audit/ru.js';
import { consoleAuditUz } from './messages/console-audit/uz.js';
import { commonRu } from './messages/common/ru.js';
import { commonUz } from './messages/common/uz.js';
import { countriesRu } from './messages/countries/ru.js';
import { countriesUz } from './messages/countries/uz.js';
import { enumsRu } from './messages/enums/ru.js';
import { enumsUz } from './messages/enums/uz.js';
import { errorsRu } from './messages/errors/ru.js';
import { errorsUz } from './messages/errors/uz.js';
import { webAuthRu } from './messages/web-auth/ru.js';
import { webAuthUz } from './messages/web-auth/uz.js';
import { webAwardsRu } from './messages/web-awards/ru.js';
import { webAwardsUz } from './messages/web-awards/uz.js';
import { webCompaniesRu } from './messages/web-companies/ru.js';
import { webCompaniesUz } from './messages/web-companies/uz.js';
import { webHomeRu } from './messages/web-home/ru.js';
import { webHomeUz } from './messages/web-home/uz.js';
import { webLayoutRu } from './messages/web-layout/ru.js';
import { webLayoutUz } from './messages/web-layout/uz.js';
import { webLegalRu } from './messages/web-legal/ru.js';
import { webLegalUz } from './messages/web-legal/uz.js';
import { webPagesRu } from './messages/web-pages/ru.js';
import { webPagesUz } from './messages/web-pages/uz.js';
import { webTendersRu } from './messages/web-tenders/ru.js';
import { webTendersUz } from './messages/web-tenders/uz.js';
import { webComplianceRu } from './messages/web-compliance/ru.js';
import { webComplianceUz } from './messages/web-compliance/uz.js';
import { webChatRu } from './messages/web-chat/ru.js';
import { webChatUz } from './messages/web-chat/uz.js';
import { webSearchRu } from './messages/web-search/ru.js';
import { webSearchUz } from './messages/web-search/uz.js';
import { webProfileRu } from './messages/web-profile/ru.js';
import { webProfileUz } from './messages/web-profile/uz.js';
import { webExpertsRu } from './messages/web-experts/ru.js';
import { webExpertsUz } from './messages/web-experts/uz.js';
import { webAlertsRu } from './messages/web-alerts/ru.js';
import { webAlertsUz } from './messages/web-alerts/uz.js';
import { webOrganizationRu } from './messages/web-organization/ru.js';
import { webOrganizationUz } from './messages/web-organization/uz.js';
import { webRecommendationsRu } from './messages/web-recommendations/ru.js';
import { webRecommendationsUz } from './messages/web-recommendations/uz.js';
import { webDashboardRu } from './messages/web-dashboard/ru.js';
import { webDashboardUz } from './messages/web-dashboard/uz.js';

const CATALOGUES: Readonly<Record<Locale, AppMessages>> = {
  en: CANONICAL_MESSAGES,
  uz: {
    common: commonUz,
    errors: errorsUz,
    enums: enumsUz,
    countries: countriesUz,
    webLayout: webLayoutUz,
    webHome: webHomeUz,
    webTenders: webTendersUz,
    webAwards: webAwardsUz,
    webCompanies: webCompaniesUz,
    webAuth: webAuthUz,
    webPages: webPagesUz,
    webLegal: webLegalUz,
    consoleLayout: consoleLayoutUz,
    consoleDashboard: consoleDashboardUz,
    consoleOrganizations: consoleOrganizationsUz,
    consoleIngestion: consoleIngestionUz,
    consoleSystem: consoleSystemUz,
    consoleExperts: consoleExpertsUz,
    consoleExpertForm: consoleExpertFormUz,
    consoleNoticeForm: consoleNoticeFormUz,
    consolePipeline: consolePipelineUz,
    consoleReview: consoleReviewUz,
    consoleAccess: consoleAccessUz,
    consoleAudit: consoleAuditUz,
    webCompliance: webComplianceUz,
    webChat: webChatUz,
    webSearch: webSearchUz,
    webProfile: webProfileUz,
    webExperts: webExpertsUz,
    webAlerts: webAlertsUz,
    webOrganization: webOrganizationUz,
    webRecommendations: webRecommendationsUz,
    webDashboard: webDashboardUz,
  },
  ru: {
    common: commonRu,
    errors: errorsRu,
    enums: enumsRu,
    countries: countriesRu,
    webLayout: webLayoutRu,
    webHome: webHomeRu,
    webTenders: webTendersRu,
    webAwards: webAwardsRu,
    webCompanies: webCompaniesRu,
    webAuth: webAuthRu,
    webPages: webPagesRu,
    webLegal: webLegalRu,
    consoleLayout: consoleLayoutRu,
    consoleDashboard: consoleDashboardRu,
    consoleOrganizations: consoleOrganizationsRu,
    consoleIngestion: consoleIngestionRu,
    consoleSystem: consoleSystemRu,
    consoleExperts: consoleExpertsRu,
    consoleExpertForm: consoleExpertFormRu,
    consoleNoticeForm: consoleNoticeFormRu,
    consolePipeline: consolePipelineRu,
    consoleReview: consoleReviewRu,
    consoleAccess: consoleAccessRu,
    consoleAudit: consoleAuditRu,
    webCompliance: webComplianceRu,
    webChat: webChatRu,
    webSearch: webSearchRu,
    webProfile: webProfileRu,
    webExperts: webExpertsRu,
    webAlerts: webAlertsRu,
    webOrganization: webOrganizationRu,
    webRecommendations: webRecommendationsRu,
    webDashboard: webDashboardRu,
  },
};

/** Every namespace of one locale, for next-intl's `getRequestConfig`. */
export function getMessages(locale: Locale): AppMessages {
  return CATALOGUES[locale];
}

/**
 * A subset of namespaces, for `NextIntlClientProvider`: client components
 * then ship only the messages they use instead of the whole catalogue.
 */
export function pickMessages<const Picked extends Namespace>(
  messages: AppMessages,
  namespaces: readonly Picked[],
): Pick<AppMessages, Picked> {
  const picked: Partial<Pick<AppMessages, Picked>> = {};
  for (const namespace of namespaces) {
    Object.assign(picked, { [namespace]: messages[namespace] });
  }
  return picked as Pick<AppMessages, Picked>;
}
