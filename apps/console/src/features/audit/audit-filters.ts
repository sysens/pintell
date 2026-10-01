import type { AuditListParams } from '@pintell/api-client';
import {
  auditActionSchema,
  auditListQuerySchema,
  idSchema,
  isoDateSchema,
  type ConsoleModule,
} from '@pintell/contracts';

import { canOpenModule, type NavAccess } from '@/lib/nav/filter';
import { schemaParam } from '@/lib/url-state/list-params';
import type { ParamValues } from '@/lib/url-state/params';

/** Entries per page of the log; the API's page-size cap. */
export const AUDIT_PAGE_SIZE = 50;

/** URL filters of the audit log, each checked by the contract's own schema. */
export const AUDIT_PARAMS = {
  actorId: schemaParam(idSchema),
  action: schemaParam(auditActionSchema),
  resourceType: schemaParam(auditListQuerySchema.shape.resourceType.unwrap()),
  resourceId: schemaParam(auditListQuerySchema.shape.resourceId.unwrap()),
  organizationId: schemaParam(idSchema),
  /** Calendar days (`YYYY-MM-DD`) in the operator's zone, both ends included. */
  from: schemaParam(isoDateSchema),
  to: schemaParam(isoDateSchema),
};

export type AuditFilters = ParamValues<typeof AUDIT_PARAMS>;
export type AuditFilterKey = keyof typeof AUDIT_PARAMS;
export const AUDIT_FILTER_KEYS = Object.keys(AUDIT_PARAMS) as AuditFilterKey[];

/** The list query of one filter combination; the cursor is added per page. */
export type AuditQuery = Omit<AuditListParams, 'cursor'>;

export type AuditQueryResult =
  | { readonly ok: true; readonly query: AuditQuery }
  | { readonly ok: false; readonly reason: 'range' };

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0');
}

/** A local wall-clock time as an ISO instant carrying the zone's offset at that moment. */
export function localInstant(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  const minutes = Math.abs(offset);
  const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  return `${day}T${time}.${pad(date.getMilliseconds(), 3)}${sign}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function localTime(isoDate: string, hours: number, minutes: number, seconds: number, ms: number) {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  const date = new Date(0);
  // setFullYear, not the Date constructor: the constructor maps years below 100 to 19xx.
  date.setFullYear(year, month - 1, day);
  date.setHours(hours, minutes, seconds, ms);
  return date;
}

/** The first instant of a calendar day in the operator's zone. */
export function startOfDay(isoDate: string): string {
  return localInstant(localTime(isoDate, 0, 0, 0, 0));
}

/** The last instant (millisecond) of a calendar day in the operator's zone. */
export function endOfDay(isoDate: string): string {
  return localInstant(localTime(isoDate, 23, 59, 59, 999));
}

/** Whether the day range is backwards; `YYYY-MM-DD` strings order chronologically. */
export function isBackwardRange(from: string | undefined, to: string | undefined): boolean {
  return from !== undefined && to !== undefined && to < from;
}

/**
 * The API query for the URL filters: day bounds become instants with the operator's
 * offset (from = start of day, to = end of day). A backwards range is not queried.
 */
export function toAuditQuery(filters: AuditFilters): AuditQueryResult {
  const { from, to, actorId, action, resourceType, resourceId, organizationId } = filters;
  if (isBackwardRange(from, to)) {
    return { ok: false, reason: 'range' };
  }
  return {
    ok: true,
    query: {
      ...(actorId === undefined ? {} : { actorId }),
      ...(action === undefined ? {} : { action }),
      ...(resourceType === undefined ? {} : { resourceType }),
      ...(resourceId === undefined ? {} : { resourceId }),
      ...(organizationId === undefined ? {} : { organizationId }),
      ...(from === undefined ? {} : { from: startOfDay(from) }),
      ...(to === undefined ? {} : { to: endOfDay(to) }),
      limit: AUDIT_PAGE_SIZE,
    },
  };
}

type RouteAccess = ConsoleModule | 'superAdmin';

/** Resource types (`audit_log.target_type`) that have a console page, and who may open it. */
const RESOURCE_ROUTES: ReadonlyMap<string, { path: string; access: RouteAccess }> = new Map([
  ['organization', { path: '/organizations', access: 'organizations' }],
  ['expert', { path: '/experts', access: 'experts' }],
  ['notice', { path: '/notices', access: 'notices' }],
  ['console_role', { path: '/access/roles', access: 'superAdmin' }],
  ['notice_summary', { path: '/review/summaries', access: 'review' }],
]);

/** The console page of an audited resource, or null when there is none this operator may open. */
export function resourceHref(
  resourceType: string,
  resourceId: string | null,
  access: NavAccess,
): string | null {
  const route = RESOURCE_ROUTES.get(resourceType);
  if (route === undefined || resourceId === null) {
    return null;
  }
  const allowed =
    route.access === 'superAdmin' ? access.isSuperAdmin : canOpenModule(access, route.access);
  return allowed ? `${route.path}/${encodeURIComponent(resourceId)}` : null;
}
