import {
  API_ROUTES,
  categoryExportResponseSchema,
  categoryImportResultSchema,
  consoleDocumentListResponseSchema,
  consoleNoticeDetailSchema,
  consoleNoticeListResponseSchema,
  consoleNoticeOptionsSchema,
  consoleRequirementListResponseSchema,
  consoleRequirementSchema,
  explorerDocumentDetailSchema,
  explorerNoticeDetailSchema,
  explorerNoticeRunsSchema,
  explorerProjectDetailSchema,
  explorerProjectListResponseSchema,
  mergeRequirementKeyResponseSchema,
  requirementKeyDefinitionSchema,
  requirementKeyListResponseSchema,
  requirementNoticeListResponseSchema,
  resanitizeResultSchema,
  type categoryExportQuerySchema,
  type CategoryExportResponse,
  type categoryImportBodySchema,
  type CategoryImportResult,
  type consoleDocumentListQuerySchema,
  type ConsoleDocumentListResponse,
  type ConsoleNoticeDetail,
  type consoleNoticeListQuerySchema,
  type ConsoleNoticeListResponse,
  type ConsoleNoticeOptions,
  type ConsoleRequirement,
  type consoleRequirementListQuerySchema,
  type ConsoleRequirementListResponse,
  type createRequirementKeyBodySchema,
  type ExplorerDocumentDetail,
  type ExplorerNoticeDetail,
  type ExplorerNoticeRuns,
  type ExplorerProjectDetail,
  type explorerProjectDocumentsQuerySchema,
  type explorerProjectListQuerySchema,
  type ExplorerProjectListResponse,
  type mergeRequirementKeyBodySchema,
  type MergeRequirementKeyResponse,
  type RequirementKeyDefinition,
  type requirementKeyListQuerySchema,
  type RequirementKeyListResponse,
  type requirementNoticeListQuerySchema,
  type RequirementNoticeListResponse,
  type ResanitizeResult,
  type reviewRequirementBodySchema,
  type updateRequirementKeyBodySchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../../transport.js';
import type { BodyOf, QueryOf } from '../../types.js';

export type ExplorerProjectListParams = QueryOf<typeof explorerProjectListQuerySchema>;
export type ExplorerProjectDocumentsParams = QueryOf<typeof explorerProjectDocumentsQuerySchema>;
export type ConsoleDocumentListParams = QueryOf<typeof consoleDocumentListQuerySchema>;
export type ConsoleNoticeListParams = QueryOf<typeof consoleNoticeListQuerySchema>;
export type ConsoleRequirementListParams = QueryOf<typeof consoleRequirementListQuerySchema>;
export type ReviewRequirementInput = BodyOf<typeof reviewRequirementBodySchema>;
export type RequirementNoticeListParams = QueryOf<typeof requirementNoticeListQuerySchema>;
export type RequirementKeyListParams = QueryOf<typeof requirementKeyListQuerySchema>;
export type CreateRequirementKeyInput = BodyOf<typeof createRequirementKeyBodySchema>;
export type UpdateRequirementKeyInput = BodyOf<typeof updateRequirementKeyBodySchema>;
export type MergeRequirementKeyInput = BodyOf<typeof mergeRequirementKeyBodySchema>;
export type CategoryExportParams = QueryOf<typeof categoryExportQuerySchema>;
export type CategoryImportInput = BodyOf<typeof categoryImportBodySchema>;

const routes = API_ROUTES.console;

/** Mirrored content, extracted requirements and their review. */
export function consoleContentApi(t: Transport) {
  return {
    explorer: {
      projects: (
        query: ExplorerProjectListParams = {},
        options?: CallOptions,
      ): Promise<ExplorerProjectListResponse> =>
        t.json(
          { method: 'GET', path: routes.explorer.projects, query, signal: options?.signal },
          explorerProjectListResponseSchema,
        ),
      project: (id: string, options?: CallOptions): Promise<ExplorerProjectDetail> =>
        t.json(
          { method: 'GET', path: routes.explorer.project(id), signal: options?.signal },
          explorerProjectDetailSchema,
        ),
      /** Documents any notice of the project links, a page at a time. */
      projectDocuments: (
        id: string,
        query: ExplorerProjectDocumentsParams = {},
        options?: CallOptions,
      ): Promise<ConsoleDocumentListResponse> =>
        t.json(
          {
            method: 'GET',
            path: routes.explorer.projectDocuments(id),
            query,
            signal: options?.signal,
          },
          consoleDocumentListResponseSchema,
        ),
      notice: (id: string, options?: CallOptions): Promise<ExplorerNoticeDetail> =>
        t.json(
          { method: 'GET', path: routes.explorer.notice(id), signal: options?.signal },
          explorerNoticeDetailSchema,
        ),
      /** Extraction runs over the notice; needs the `compliance` module too. */
      noticeRuns: (id: string, options?: CallOptions): Promise<ExplorerNoticeRuns> =>
        t.json(
          { method: 'GET', path: routes.explorer.noticeRuns(id), signal: options?.signal },
          explorerNoticeRunsSchema,
        ),
      document: (id: string, options?: CallOptions): Promise<ExplorerDocumentDetail> =>
        t.json(
          { method: 'GET', path: routes.explorer.document(id), signal: options?.signal },
          explorerDocumentDetailSchema,
        ),
    },
    documents: {
      list: (
        query: ConsoleDocumentListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleDocumentListResponse> =>
        t.json(
          { method: 'GET', path: routes.documents.list, query, signal: options?.signal },
          consoleDocumentListResponseSchema,
        ),
    },
    notices: {
      list: (
        query: ConsoleNoticeListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleNoticeListResponse> =>
        t.json(
          { method: 'GET', path: routes.notices.list, query, signal: options?.signal },
          consoleNoticeListResponseSchema,
        ),
      get: (id: string, options?: CallOptions): Promise<ConsoleNoticeDetail> =>
        t.json(
          { method: 'GET', path: routes.notices.detail(id), signal: options?.signal },
          consoleNoticeDetailSchema,
        ),
      /** The notice types and procurement methods the filters can take. */
      options: (options?: CallOptions): Promise<ConsoleNoticeOptions> =>
        t.json(
          { method: 'GET', path: routes.notices.options, signal: options?.signal },
          consoleNoticeOptionsSchema,
        ),
      resanitize: (id: string, options?: CallOptions): Promise<ResanitizeResult> =>
        t.json(
          { method: 'POST', path: routes.notices.resanitize(id), signal: options?.signal },
          resanitizeResultSchema,
        ),
    },
    requirements: {
      list: (
        query: ConsoleRequirementListParams = {},
        options?: CallOptions,
      ): Promise<ConsoleRequirementListResponse> =>
        t.json(
          { method: 'GET', path: routes.requirements.list, query, signal: options?.signal },
          consoleRequirementListResponseSchema,
        ),
      /** Tenders that have requirements, for the audit's tender picker. */
      notices: (
        query: RequirementNoticeListParams = {},
        options?: CallOptions,
      ): Promise<RequirementNoticeListResponse> =>
        t.json(
          { method: 'GET', path: routes.requirements.notices, query, signal: options?.signal },
          requirementNoticeListResponseSchema,
        ),
      review: (
        id: string,
        body: ReviewRequirementInput,
        options?: CallOptions,
      ): Promise<ConsoleRequirement> =>
        t.json(
          { method: 'POST', path: routes.requirements.review(id), body, signal: options?.signal },
          consoleRequirementSchema,
        ),
    },
    requirementKeys: {
      list: (
        query: RequirementKeyListParams = {},
        options?: CallOptions,
      ): Promise<RequirementKeyListResponse> =>
        t.json(
          { method: 'GET', path: routes.requirementKeys.list, query, signal: options?.signal },
          requirementKeyListResponseSchema,
        ),
      create: (
        body: CreateRequirementKeyInput,
        options?: CallOptions,
      ): Promise<RequirementKeyDefinition> =>
        t.json(
          { method: 'POST', path: routes.requirementKeys.list, body, signal: options?.signal },
          requirementKeyDefinitionSchema,
        ),
      update: (
        key: string,
        body: UpdateRequirementKeyInput,
        options?: CallOptions,
      ): Promise<RequirementKeyDefinition> =>
        t.json(
          {
            method: 'PATCH',
            path: routes.requirementKeys.detail(key),
            body,
            signal: options?.signal,
          },
          requirementKeyDefinitionSchema,
        ),
      /** Only unused, non-canonical keys can be deleted (`conflict` otherwise). */
      remove: (key: string, options?: CallOptions): Promise<void> =>
        t.empty({
          method: 'DELETE',
          path: routes.requirementKeys.detail(key),
          signal: options?.signal,
        }),
      merge: (
        key: string,
        body: MergeRequirementKeyInput,
        options?: CallOptions,
      ): Promise<MergeRequirementKeyResponse> =>
        t.json(
          {
            method: 'POST',
            path: routes.requirementKeys.merge(key),
            body,
            signal: options?.signal,
          },
          mergeRequirementKeyResponseSchema,
        ),
    },
    categories: {
      export: (
        query: CategoryExportParams = {},
        options?: CallOptions,
      ): Promise<CategoryExportResponse> =>
        t.json(
          { method: 'GET', path: routes.categories.export, query, signal: options?.signal },
          categoryExportResponseSchema,
        ),
      import: (body: CategoryImportInput, options?: CallOptions): Promise<CategoryImportResult> =>
        t.json(
          { method: 'POST', path: routes.categories.import, body, signal: options?.signal },
          categoryImportResultSchema,
        ),
    },
  };
}

export type ConsoleContentApi = ReturnType<typeof consoleContentApi>;
