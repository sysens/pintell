export {
  AWARD_PARSER_VERSION,
  isAnonymousAwardee,
  isJointVenture,
  isUsefulAward,
  parseAwardText,
  type AwardBid,
  type AwardCompany,
  type AwardDetails,
  type AwardTemplate,
} from './awards.js';
export { moneyParts, priceOf, singlePart } from './award-money.js';
export { extractBodyContacts } from './body-contacts.js';
export {
  classifyCategory,
  describeCategoryGuess,
  rulesMayOverwrite,
  shouldApplyRulesGuess,
  type CategoryGuess,
  type CategoryInput,
  type CategoryOverrule,
} from './categories.js';
export {
  GROUP_DECIDES,
  METHOD_HINTS,
  NON_CONSULTING_METHODS,
  type ScoredCategory,
} from './category-keywords.js';
export {
  CATEGORY_REVIEW_EXPORT_COLUMNS,
  CATEGORY_REVIEW_IMPORT_COLUMNS,
  MAX_CORRECTION_ROWS,
  categoryReviewHeader,
  formatCategoryReviewRow,
  parseCategoryCorrections,
  planCategoryCorrection,
  type CategoryCorrection,
  type CategoryReviewExportRow,
  type CorrectionIssue,
  type CorrectionParseResult,
  type CorrectionPlan,
} from './category-review.js';
export { companyNameKey, companySlug } from './companies.js';
export { type FirmAlias, type FirmAppearance, mergeFirms } from './firm-merge.js';
export { firmCountry, type FirmName, firmName, firmTokens } from './firm-names.js';
export {
  AMBIGUOUS_SELECTION_METHODS,
  FIRM_SELECTION_METHODS,
  classifyAudience,
  type AudienceBasis,
  type AudienceGuess,
  type AudienceInput,
} from './consulting.js';
export {
  CONTACT_CONFIDENCE,
  CONTACT_TIER_PRIORITY,
  contactConfidence,
  isReachable,
  normaliseWebsite,
  type Contact,
  type ContactOrigin,
  type ContactPurpose,
  type RankedContact,
} from './contact-types.js';
export {
  bankContacts,
  buildContacts,
  dedupeAgainstPrimary,
  primaryContact,
  type ContactGroup,
  type ContactSet,
  type ContactsInput,
  type NoticeContactFields,
  type TeamLeadEnrichment,
} from './contacts.js';
export {
  detectDelimiter,
  formatCsvRow,
  parseCsv,
  type CsvDelimiter,
  type CsvParseResult,
  type CsvRecord,
} from './csv.js';
export { COUNTRY_TIME_ZONES, MULTI_ZONE_COUNTRIES, SOURCE_TIME_ZONES } from './deadline-zones.js';
export {
  formatCalendarDate,
  formatLocalClock,
  parseCalendarDate,
  parseLocalTime,
  resolveDeadline,
  timeZoneForCountry,
  zoneForSource,
  type CalendarDate,
  type DeadlineInput,
  type LocalClock,
  type ResolvedDeadline,
} from './deadlines.js';
export { esrsContactBlock, extractEsrsContacts, type EsrsContact } from './esrs.js';
export {
  AWARD_NOTICE_TYPE,
  daysUntilDeadline,
  isActionable,
  isAward,
  isBiddingOpen,
  isClosedByIssuer,
  isFocus,
  isOpen,
  isOpportunity,
  tenderStage,
  type FocusFields,
} from './focus.js';
export {
  type FollowUpFlags,
  type NoticeFollowUps,
  planNoticeFollowUps,
  type WrittenNotice,
} from './follow-ups.js';
export { containsKeyword } from './keywords.js';
export { nameKey, samePerson } from './names.js';
export {
  extractNoticeLinks,
  findTorEmail,
  formHoldsTor,
  mentionsTor,
  torAvailability,
  type NoticeLink,
  type NoticeLinkKind,
  type TorAvailability,
  type TorState,
} from './notice-links.js';
export { resolveTenderFilters, type ResolvedTenderFilters } from './filter-geography.js';
export { TENDER_VIEW_PRESETS, tenderListSort, withTenderView } from './views.js';
export {
  CIS_PLUS_COUNTRIES,
  COUNTRY_GROUPS,
  DEFAULT_COUNTRY_GROUP,
  anyInGroup,
  canonicalCountries,
  canonicalCountry,
  groupCountries,
  ingestScope,
  isInGroup,
  primaryCountry,
  type GroupCountry,
  type IngestScope,
} from './regions.js';
export {
  ALLOWED_ATTRIBUTES,
  ALLOWED_SCHEMES,
  ALLOWED_TAGS,
  STRIP_WITH_CONTENT,
  htmlToText,
  sanitizeNoticeHtml,
  type HtmlToTextOptions,
} from './sanitize.js';
export {
  TENDER_SLUG_FALLBACK,
  TENDER_SLUG_MAX_LENGTH,
  tenderSlug,
  transliterateCyrillic,
} from './slug.js';
export {
  classifySubcategory,
  describeSubcategoryGuess,
  type SubcategoryGuess,
  type SubcategoryInput,
} from './subcategories.js';
export {
  PATTERN_EMAIL_CONFIDENCE,
  STAFF_EMAIL_DOMAIN,
  classifyProfessionalLink,
  deriveWorkEmail,
  isStaffEmail,
  splitTeamLeadNames,
  teamLeadKey,
  teamLeadKeyFromSlug,
  teamLeadUrlSlug,
  type DerivedWorkEmail,
  type ProfessionalLink,
  type ProfessionalLinkKind,
} from './team-leads.js';
