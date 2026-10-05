'use client';

import type {
  Assessment,
  ExtractionState,
  MatchScore,
  PartnersResponse,
  SimilarAwardsResponse,
  SourceViewerPayload,
  TenderDocuments,
  TenderAnalysis,
  TenderExperts,
  TenderScopeSummary,
} from '@pintell/contracts';
import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useApiClient } from '@/lib/api/browser';

/** Query keys of one tender's member panels; the first two parts invalidate them all. */
export const tenderKeys = {
  all: (tenderId: string) => ['tender-tools', tenderId] as const,
  analysis: (tenderId: string) => ['tender-tools', tenderId, 'analysis'] as const,
  assessments: (tenderId: string) => ['tender-tools', tenderId, 'assessment'] as const,
  assessment: (tenderId: string) => ['tender-tools', tenderId, 'assessment', 'profile'] as const,
  summary: (tenderId: string) => ['tender-tools', tenderId, 'summary'] as const,
  match: (tenderId: string) => ['tender-tools', tenderId, 'match'] as const,
  documents: (tenderId: string) => ['tender-tools', tenderId, 'documents'] as const,
  source: (tenderId: string, documentId: string | null) =>
    ['tender-tools', tenderId, 'source', documentId] as const,
  experts: (tenderId: string) => ['tender-tools', tenderId, 'experts'] as const,
  similarAwards: (tenderId: string) => ['tender-tools', tenderId, 'similar-awards'] as const,
  partners: (tenderId: string) => ['tender-tools', tenderId, 'partners'] as const,
};

/**
 * The organization's assessment of its saved profile. A refetch keeps the
 * previous answer on screen until the new one arrives, so the page never
 * collapses to a skeleton under the vendor's cursor. (The joint-venture
 * reading needs a partner's profile, which the page does not collect, so it
 * is not offered here; the engine's joint-venture rules still apply.)
 */
export function useAssessment(tenderId: string): UseQueryResult<Assessment> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.assessment(tenderId),
    queryFn: ({ signal }) => api.compliance.assess(tenderId, {}, { signal }),
    placeholderData: keepPreviousData,
  });
}

/** States in which the analysis is still being read: the page polls until it settles. */
export function isAnalysing(state: ExtractionState | undefined): boolean {
  return state === 'queued' || state === 'running';
}

/** The tender's shared analysis; polled while a read is queued or running. */
export function useAnalysis(tenderId: string): UseQueryResult<TenderAnalysis> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.analysis(tenderId),
    queryFn: ({ signal }) => api.compliance.analysis(tenderId, { signal }),
    refetchInterval: (query) => (isAnalysing(query.state.data?.state) ? 4000 : false),
  });
}

export function useScopeSummary(tenderId: string): UseQueryResult<TenderScopeSummary> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.summary(tenderId),
    queryFn: ({ signal }) => api.compliance.summary(tenderId, { signal }),
  });
}

export function useMatchScore(tenderId: string): UseQueryResult<MatchScore> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.match(tenderId),
    queryFn: ({ signal }) => api.compliance.match(tenderId, { signal }),
  });
}

export function useTenderDocuments(tenderId: string): UseQueryResult<TenderDocuments> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.documents(tenderId),
    queryFn: ({ signal }) => api.tenders.documents(tenderId, { signal }),
  });
}

/** The source the requirements were read from; `documentId` null asks for the best one. */
export function useSource(
  tenderId: string,
  documentId: string | null,
  enabled: boolean,
): UseQueryResult<SourceViewerPayload> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.source(tenderId, documentId),
    queryFn: ({ signal }) =>
      api.compliance.source(tenderId, documentId === null ? {} : { documentId }, { signal }),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useTenderExperts(tenderId: string): UseQueryResult<TenderExperts> {
  const api = useApiClient();
  return useQuery({
    queryKey: tenderKeys.experts(tenderId),
    queryFn: ({ signal }) => api.tenders.experts(tenderId, { signal }),
  });
}

export function useSimilarAwards(
  tenderId: string,
  limit: number,
): UseQueryResult<SimilarAwardsResponse> {
  const api = useApiClient();
  return useQuery({
    queryKey: [...tenderKeys.similarAwards(tenderId), limit],
    queryFn: ({ signal }) => api.tenders.similarAwards(tenderId, { limit }, { signal }),
  });
}

export function usePartners(tenderId: string, limit: number): UseQueryResult<PartnersResponse> {
  const api = useApiClient();
  return useQuery({
    queryKey: [...tenderKeys.partners(tenderId), limit],
    queryFn: ({ signal }) => api.tenders.partners(tenderId, { limit }, { signal }),
  });
}
