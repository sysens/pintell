import {
  API_ROUTES,
  healthLiveSchema,
  healthReadySchema,
  markNotificationsReadResponseSchema,
  meSchema,
  notificationListResponseSchema,
  organizationScreeningSchema,
  organizationUsageSchema,
  savedSearchListResponseSchema,
  savedSearchSchema,
  vendorProfileSchema,
  type createSavedSearchBodySchema,
  type HealthLive,
  type HealthReady,
  type markNotificationsReadBodySchema,
  type MarkNotificationsReadResponse,
  type Me,
  type notificationListQuerySchema,
  type NotificationListResponse,
  type OrganizationScreening,
  type OrganizationUsage,
  type SavedSearch,
  type SavedSearchListResponse,
  type updateSavedSearchBodySchema,
  type VendorProfile,
  type vendorProfileInputSchema,
} from '@pintell/contracts';

import type { CallOptions, Transport } from '../transport.js';
import type { BodyOf, QueryOf } from '../types.js';
import { evidenceApi } from './evidence.js';
import { expertSearchesApi } from './expert-searches.js';
import { partnersApi } from './partners.js';

export type UpdateVendorProfileInput = BodyOf<typeof vendorProfileInputSchema>;
export type CreateSavedSearchInput = BodyOf<typeof createSavedSearchBodySchema>;
export type UpdateSavedSearchInput = BodyOf<typeof updateSavedSearchBodySchema>;
export type NotificationListParams = QueryOf<typeof notificationListQuerySchema>;
export type MarkNotificationsReadInput = BodyOf<typeof markNotificationsReadBodySchema>;

export function healthApi(t: Transport) {
  return {
    live: (options?: CallOptions): Promise<HealthLive> =>
      t.json(
        { method: 'GET', path: API_ROUTES.health.live, signal: options?.signal },
        healthLiveSchema,
      ),
    /** Rejects with `service_unavailable` (HTTP 503) when a dependency is down. */
    ready: (options?: CallOptions): Promise<HealthReady> =>
      t.json(
        { method: 'GET', path: API_ROUTES.health.ready, signal: options?.signal },
        healthReadySchema,
      ),
  };
}

/** The signed-in user, their organization's vendor profile, its evidence and its usage. */
export function organizationApi(t: Transport) {
  return {
    me: (options?: CallOptions): Promise<Me> =>
      t.json({ method: 'GET', path: API_ROUTES.me, signal: options?.signal }, meSchema),
    profile: (options?: CallOptions): Promise<VendorProfile> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.profile, signal: options?.signal },
        vendorProfileSchema,
      ),
    updateProfile: (
      body: UpdateVendorProfileInput,
      options?: CallOptions,
    ): Promise<VendorProfile> =>
      t.json(
        { method: 'PUT', path: API_ROUTES.organization.profile, body, signal: options?.signal },
        vendorProfileSchema,
      ),
    /** The documents profile facts point at; a fact with one is verified. */
    evidence: evidenceApi(t),
    /** Firms the organization would bid with, and the JV reading of a tender with one. */
    partners: partnersApi(t),
    /** Tender documents of the organization's own, read for the experts they ask for. */
    expertSearches: expertSearchesApi(t),
    /** The latest sanctions screening of the organization's names (informational). */
    screening: (options?: CallOptions): Promise<OrganizationScreening> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.screening, signal: options?.signal },
        organizationScreeningSchema,
      ),
    usage: (options?: CallOptions): Promise<OrganizationUsage> =>
      t.json(
        { method: 'GET', path: API_ROUTES.organization.usage, signal: options?.signal },
        organizationUsageSchema,
      ),
  };
}

/** Saved searches with alert cadence, and the in-app notification feed. */
export function alertsApi(t: Transport) {
  return {
    savedSearches: {
      list: (options?: CallOptions): Promise<SavedSearchListResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.savedSearches.list, signal: options?.signal },
          savedSearchListResponseSchema,
        ),
      create: (body: CreateSavedSearchInput, options?: CallOptions): Promise<SavedSearch> =>
        t.json(
          { method: 'POST', path: API_ROUTES.savedSearches.list, body, signal: options?.signal },
          savedSearchSchema,
        ),
      update: (
        id: string,
        body: UpdateSavedSearchInput,
        options?: CallOptions,
      ): Promise<SavedSearch> =>
        t.json(
          {
            method: 'PATCH',
            path: API_ROUTES.savedSearches.detail(id),
            body,
            signal: options?.signal,
          },
          savedSearchSchema,
        ),
      remove: (id: string, options?: CallOptions): Promise<void> =>
        t.empty({
          method: 'DELETE',
          path: API_ROUTES.savedSearches.detail(id),
          signal: options?.signal,
        }),
    },
    notifications: {
      list: (
        query: NotificationListParams = {},
        options?: CallOptions,
      ): Promise<NotificationListResponse> =>
        t.json(
          { method: 'GET', path: API_ROUTES.notifications.list, query, signal: options?.signal },
          notificationListResponseSchema,
        ),
      markRead: (
        body: MarkNotificationsReadInput,
        options?: CallOptions,
      ): Promise<MarkNotificationsReadResponse> =>
        t.json(
          { method: 'POST', path: API_ROUTES.notifications.read, body, signal: options?.signal },
          markNotificationsReadResponseSchema,
        ),
    },
  };
}

export type HealthApi = ReturnType<typeof healthApi>;
export type OrganizationApi = ReturnType<typeof organizationApi>;
export type AlertsApi = ReturnType<typeof alertsApi>;
