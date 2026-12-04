'use client';

import type { NameScreening, OrganizationScreening, PartnerList } from '@pintell/contracts';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useApiClient } from '@/lib/api/browser';

/** Query keys of the organization's own records, read by the profile and the tender pages. */
export const organizationKeys = {
  partners: ['organization', 'partners'] as const,
  /** Under `partners`, so a saved or deleted partner refreshes it too. */
  partnerScreening: ['organization', 'partners', 'screening'] as const,
  screening: ['organization', 'screening'] as const,
};

/** The organization's JV partners, alphabetical (M3 section H); an expert account has none. */
export function usePartnerList(enabled = true): UseQueryResult<PartnerList> {
  const api = useApiClient();
  return useQuery({
    queryKey: organizationKeys.partners,
    queryFn: ({ signal }) => api.organization.partners.list({ signal }),
    enabled,
  });
}

/** The latest sanctions screening of the organization's names; null until the first run. */
export function useScreening(): UseQueryResult<OrganizationScreening> {
  const api = useApiClient();
  return useQuery({
    queryKey: organizationKeys.screening,
    queryFn: ({ signal }) => api.organization.screening({ signal }),
  });
}

/** The saved partners against the debarment lists, as the radar screens bidders. */
export function usePartnerScreening(): UseQueryResult<NameScreening> {
  const api = useApiClient();
  return useQuery({
    queryKey: organizationKeys.partnerScreening,
    queryFn: ({ signal }) => api.organization.partners.screening({ signal }),
  });
}
