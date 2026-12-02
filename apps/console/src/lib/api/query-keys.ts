import type {
  AuditListParams,
  CategoryExportParams,
  ConsoleDocumentListParams,
  ConsoleExpertListParams,
  ConsoleNoticeListParams,
  ConsoleOrganizationListParams,
  ConsoleRequirementListParams,
  ConsoleSummaryListParams,
  ConsoleUserListParams,
  ExpertFacetQueryParams,
  ExpertMatchParams,
  ExplorerProjectListParams,
  ManualNoticeDuplicatesParams,
  PartitionListParams,
  RequirementKeyListParams,
  SyncRunListParams,
  TermListParams,
} from '@pintell/api-client';
import type { ExpertFacet } from '@pintell/contracts';

const ROOT = 'console';

/**
 * Query keys for every console resource. A list key starts with its resource's `all`
 * key, so invalidating `all` refreshes every page and filter combination of that list.
 */
export const queryKeys = {
  overview: [ROOT, 'overview'] as const,
  system: [ROOT, 'system'] as const,
  queues: [ROOT, 'queues'] as const,
  /** One queued job an operator follows until it ends. */
  job: (queue: string, id: string) => [ROOT, 'job', queue, id] as const,
  harvest: [ROOT, 'harvest'] as const,
  mirror: [ROOT, 'mirror'] as const,
  classification: [ROOT, 'classification'] as const,
  syncRuns: {
    all: [ROOT, 'sync-runs'] as const,
    list: (params: SyncRunListParams) => [ROOT, 'sync-runs', params] as const,
  },
  partitions: {
    all: [ROOT, 'partitions'] as const,
    list: (params: PartitionListParams) => [ROOT, 'partitions', params] as const,
    /** Archive progress tiles, under `all` so every partition action refreshes them too. */
    summary: [ROOT, 'partitions', 'summary'] as const,
  },
  organizations: {
    all: [ROOT, 'organizations'] as const,
    lists: [ROOT, 'organizations', 'list'] as const,
    list: (params: ConsoleOrganizationListParams) =>
      [ROOT, 'organizations', 'list', params] as const,
    detail: (id: string) => [ROOT, 'organizations', 'detail', id] as const,
    questions: (id: string) => [ROOT, 'organizations', 'questions', id] as const,
    profile: (id: string) => [ROOT, 'organizations', 'profile', id] as const,
  },
  quotaPolicy: [ROOT, 'quota-policy'] as const,
  experts: {
    all: [ROOT, 'experts'] as const,
    lists: [ROOT, 'experts', 'list'] as const,
    list: (params: ConsoleExpertListParams) => [ROOT, 'experts', 'list', params] as const,
    detail: (id: string) => [ROOT, 'experts', 'detail', id] as const,
    match: (params: ExpertMatchParams) => [ROOT, 'experts', 'match', params] as const,
    /** Directory facet counts (`GET /v1/experts/facets/:facet`) under the current filters. */
    facet: (facet: ExpertFacet, params: ExpertFacetQueryParams) =>
      [ROOT, 'experts', 'facet', facet, params] as const,
    taxonomy: [ROOT, 'experts', 'taxonomy'] as const,
  },
  expertCategories: [ROOT, 'expert-categories'] as const,
  terms: {
    all: [ROOT, 'terms'] as const,
    list: (params: TermListParams) => [ROOT, 'terms', params] as const,
  },
  explorer: {
    all: [ROOT, 'explorer'] as const,
    projects: (params: ExplorerProjectListParams) =>
      [ROOT, 'explorer', 'projects', params] as const,
    project: (id: string) => [ROOT, 'explorer', 'project', id] as const,
    notice: (id: string) => [ROOT, 'explorer', 'notice', id] as const,
    noticeRuns: (id: string) => [ROOT, 'explorer', 'notice-runs', id] as const,
    document: (id: string) => [ROOT, 'explorer', 'document', id] as const,
  },
  documents: {
    all: [ROOT, 'documents'] as const,
    list: (params: ConsoleDocumentListParams) => [ROOT, 'documents', params] as const,
  },
  notices: {
    all: [ROOT, 'notices'] as const,
    lists: [ROOT, 'notices', 'list'] as const,
    list: (params: ConsoleNoticeListParams) => [ROOT, 'notices', 'list', params] as const,
    detail: (id: string) => [ROOT, 'notices', 'detail', id] as const,
    /** A manual notice as its edit form starts from. */
    manual: (id: string) => [ROOT, 'notices', 'manual', id] as const,
    /** The duplicate check of the notice form, per question asked. */
    duplicates: (params: ManualNoticeDuplicatesParams) =>
      [ROOT, 'notices', 'duplicates', params] as const,
  },
  requirements: {
    all: [ROOT, 'requirements'] as const,
    list: (params: ConsoleRequirementListParams) => [ROOT, 'requirements', params] as const,
  },
  summaries: {
    all: [ROOT, 'summaries'] as const,
    list: (params: ConsoleSummaryListParams) => [ROOT, 'summaries', 'list', params] as const,
    detail: (noticeId: string) => [ROOT, 'summaries', 'detail', noticeId] as const,
  },
  requirementKeys: {
    all: [ROOT, 'requirement-keys'] as const,
    list: (params: RequirementKeyListParams) => [ROOT, 'requirement-keys', params] as const,
  },
  categoryExport: (params: CategoryExportParams) => [ROOT, 'category-export', params] as const,
  compliance: [ROOT, 'compliance'] as const,
  aiUsage: (days: number) => [ROOT, 'ai-usage', days] as const,
  radarStatus: [ROOT, 'radar'] as const,
  index: [ROOT, 'index'] as const,
  roles: [ROOT, 'access', 'roles'] as const,
  users: {
    all: [ROOT, 'access', 'users'] as const,
    list: (params: ConsoleUserListParams) => [ROOT, 'access', 'users', params] as const,
  },
  audit: {
    all: [ROOT, 'audit'] as const,
    /** Cursor pages of one filter combination (`useInfiniteQuery`); the cursor is not part of it. */
    list: (params: Omit<AuditListParams, 'cursor'>) => [ROOT, 'audit', params] as const,
  },
} as const;
