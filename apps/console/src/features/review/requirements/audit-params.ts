import type { ConsoleRequirementListParams } from '@pintell/api-client';
import {
  APPLIES_TO,
  EXTRACTION_LAYERS,
  GROUNDING_STATES,
  IMPORTANCE_LEVELS,
  REVIEW_STATUSES,
  idSchema,
  noticeIdSchema,
  storedRequirementKeySchema,
} from '@pintell/contracts';

import { enumListParam, schemaParam } from '@/lib/url-state/list-params';
import {
  enumParam,
  pageParam,
  textParam,
  type ParamPatch,
  type ParamValues,
} from '@/lib/url-state/params';
import type { UrlParamsUpdateOptions } from '@/lib/url-state/use-url-params';

/** Whether the tender requires the criterion or only prefers it. */
export const MANDATORY_VALUES = ['mandatory', 'optional'] as const;

/**
 * Filters of the requirements audit, kept in the URL. Other screens link here with
 * `?noticeId=` or `?documentId=`, so those two are part of the spec as well.
 */
export const AUDIT_PARAMS = {
  mandatory: enumParam(MANDATORY_VALUES),
  appliesTo: enumListParam(APPLIES_TO),
  grounding: enumListParam(GROUNDING_STATES),
  layer: enumListParam(EXTRACTION_LAYERS),
  importance: enumListParam(IMPORTANCE_LEVELS),
  reviewStatus: enumListParam(REVIEW_STATUSES),
  key: schemaParam(storedRequirementKeySchema),
  noticeId: schemaParam(noticeIdSchema),
  documentId: schemaParam(idSchema),
  q: textParam,
  page: pageParam,
};

export type AuditParams = ParamValues<typeof AUDIT_PARAMS>;
export type SetAuditParams = (
  patch: ParamPatch<typeof AUDIT_PARAMS>,
  options?: UrlParamsUpdateOptions,
) => void;

/** Every filter removed (the page resets with them). */
export const NO_AUDIT_FILTERS: ParamPatch<typeof AUDIT_PARAMS> = {
  mandatory: undefined,
  appliesTo: undefined,
  grounding: undefined,
  layer: undefined,
  importance: undefined,
  reviewStatus: undefined,
  key: undefined,
  noticeId: undefined,
  documentId: undefined,
  q: undefined,
};

function listOrNothing<V extends string>(values: V[]): V[] | undefined {
  return values.length === 0 ? undefined : values;
}

/** The API query for the parsed URL. */
export function toRequirementQuery(params: AuditParams): ConsoleRequirementListParams {
  return {
    grounding: listOrNothing(AUDIT_PARAMS.grounding.split(params.grounding)),
    layer: listOrNothing(AUDIT_PARAMS.layer.split(params.layer)),
    importance: listOrNothing(AUDIT_PARAMS.importance.split(params.importance)),
    reviewStatus: listOrNothing(AUDIT_PARAMS.reviewStatus.split(params.reviewStatus)),
    isMandatory: params.mandatory === undefined ? undefined : params.mandatory === 'mandatory',
    appliesTo: listOrNothing(AUDIT_PARAMS.appliesTo.split(params.appliesTo)),
    key: params.key,
    noticeId: params.noticeId,
    documentId: params.documentId,
    q: params.q,
    page: params.page,
  };
}

export function hasAuditFilters(params: AuditParams): boolean {
  return Object.keys(NO_AUDIT_FILTERS).some(
    (name) => params[name as keyof typeof NO_AUDIT_FILTERS] !== undefined,
  );
}
