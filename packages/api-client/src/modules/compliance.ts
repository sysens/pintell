import {
  type AnalysisRequestResponse,
  analysisRequestResponseSchema,
  type SimilarityRequestResponse,
  similarityRequestResponseSchema,
  API_ROUTES,
  assessmentSchema,
  matchScoreSchema,
  recommendationsResponseSchema,
  sourceViewerSchema,
  tenderRequirementsSchema,
  tenderScopeSummarySchema,
  type assessBodySchema,
  type Assessment,
  type declarationsBodySchema,
  type MatchScore,
  type recommendationsQuerySchema,
  type RecommendationsResponse,
  type SourceViewerPayload,
  type sourceViewerQuerySchema,
  type TenderAnalysis,
  tenderAnalysisSchema,
  type TenderRequirements,
  type TenderScopeSummary,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf, QueryOf } from '../types.js';

export type AssessInput = BodyOf<typeof assessBodySchema>;
export type DeclarationsInput = BodyOf<typeof declarationsBodySchema>;
export type SourceViewerParams = QueryOf<typeof sourceViewerQuerySchema>;
export type RecommendationsParams = QueryOf<typeof recommendationsQuerySchema>;

/** What a tender requires, and how the active organization measures up. */
export function complianceApi(t: Transport) {
  return {
    requirements: (tenderId: string, options?: CallOptions): Promise<TenderRequirements> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.requirements(tenderId), signal: options?.signal },
        tenderRequirementsSchema,
      ),
    /** Where the tender's shared analysis stands, and today's allowance. */
    analysis: (tenderId: string, options?: CallOptions): Promise<TenderAnalysis> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.analysis(tenderId), signal: options?.signal },
        tenderAnalysisSchema,
      ),
    /** Asks for the analysis: starts the read, or reuses one another organization started. */
    requestAnalysis: (tenderId: string, options?: CallOptions): Promise<AnalysisRequestResponse> =>
      t.json(
        { method: 'POST', path: API_ROUTES.tenders.analysis(tenderId), signal: options?.signal },
        analysisRequestResponseSchema,
      ),
    /** Asks the AI whether the firm's projects are the similar work the open criteria name. */
    requestSimilarity: (
      tenderId: string,
      options?: CallOptions,
    ): Promise<SimilarityRequestResponse> =>
      t.json(
        { method: 'POST', path: API_ROUTES.tenders.similarity(tenderId), signal: options?.signal },
        similarityRequestResponseSchema,
      ),
    summary: (tenderId: string, options?: CallOptions): Promise<TenderScopeSummary> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.summary(tenderId), signal: options?.signal },
        tenderScopeSummarySchema,
      ),
    assess: (
      tenderId: string,
      body: AssessInput = {},
      options?: CallOptions,
    ): Promise<Assessment> =>
      t.json(
        {
          method: 'POST',
          path: API_ROUTES.tenders.assessment(tenderId),
          body,
          signal: options?.signal,
        },
        assessmentSchema,
      ),
    /** Stores the answers and returns the assessment recomputed with them. */
    declare: (
      tenderId: string,
      body: DeclarationsInput,
      options?: CallOptions,
    ): Promise<Assessment> =>
      t.json(
        {
          method: 'PUT',
          path: API_ROUTES.tenders.declarations(tenderId),
          body,
          signal: options?.signal,
        },
        assessmentSchema,
      ),
    match: (tenderId: string, options?: CallOptions): Promise<MatchScore> =>
      t.json(
        { method: 'GET', path: API_ROUTES.tenders.match(tenderId), signal: options?.signal },
        matchScoreSchema,
      ),
    source: (
      tenderId: string,
      query: SourceViewerParams = {},
      options?: CallOptions,
    ): Promise<SourceViewerPayload> =>
      t.json(
        {
          method: 'GET',
          path: API_ROUTES.tenders.source(tenderId),
          query,
          signal: options?.signal,
        },
        sourceViewerSchema,
      ),
    recommendations: (
      query: RecommendationsParams = {},
      options?: CallOptions,
    ): Promise<RecommendationsResponse> =>
      t.json(
        { method: 'GET', path: API_ROUTES.recommendations, query, signal: options?.signal },
        recommendationsResponseSchema,
      ),
  };
}

export type ComplianceApi = ReturnType<typeof complianceApi>;
