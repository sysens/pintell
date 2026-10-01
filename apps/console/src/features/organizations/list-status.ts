import type { ConsoleOrganizationListParams } from '@pintell/api-client';
import {
  type AccountType,
  ORGANIZATION_STATUSES,
  type OrganizationStatus,
  type Plan,
} from '@pintell/contracts';

/** `all` lifts the default status filter: the list opens on the review queue (legacy `?status=new`). */
export const ALL_STATUSES = 'all';
export const DEFAULT_STATUS: OrganizationStatus = 'pending';

export const STATUS_PARAM_VALUES = [...ORGANIZATION_STATUSES, ALL_STATUSES] as const;
export type StatusParam = (typeof STATUS_PARAM_VALUES)[number];

export interface OrganizationFilters {
  readonly status?: StatusParam | undefined;
  readonly plan?: Plan | undefined;
  /** Companies or experts (derived from the kind). */
  readonly type?: AccountType | undefined;
  readonly q?: string | undefined;
  readonly page?: number | undefined;
  readonly size?: number | undefined;
}

/** The status the list shows: the URL's, or the review queue when it names none. */
export function effectiveStatus(filters: OrganizationFilters): StatusParam {
  return filters.status ?? DEFAULT_STATUS;
}

/**
 * The request behind the list. `/organizations` and `/organizations?status=pending`
 * (the dashboard's shortcut) ask for the same page, so they share one cached query.
 */
export function listParams(filters: OrganizationFilters): ConsoleOrganizationListParams {
  const status = effectiveStatus(filters);
  return {
    status: status === ALL_STATUSES ? undefined : status,
    plan: filters.plan,
    accountType: filters.type,
    q: filters.q,
    page: filters.page,
    pageSize: filters.size,
  };
}

/**
 * Whether anything narrows the list. The default queue counts as a filter, so the
 * list offers "Clear filters" from the moment it opens and every organization is
 * one click away.
 */
export function isFiltered(filters: OrganizationFilters): boolean {
  return (
    effectiveStatus(filters) !== ALL_STATUSES ||
    filters.plan !== undefined ||
    filters.type !== undefined ||
    filters.q !== undefined
  );
}

/** What "Clear filters" writes: every status, every plan and account type, no text. */
export const CLEARED_FILTERS = {
  status: ALL_STATUSES,
  plan: undefined,
  type: undefined,
  q: undefined,
} as const;

/** Whether the list is the untouched review queue (its empty state says so). */
export function isReviewQueue(filters: OrganizationFilters): boolean {
  return (
    effectiveStatus(filters) === DEFAULT_STATUS &&
    filters.plan === undefined &&
    filters.type === undefined &&
    filters.q === undefined
  );
}
