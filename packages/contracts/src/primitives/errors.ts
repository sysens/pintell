import { z } from 'zod';

/**
 * Stable machine codes for every API failure. Clients translate the code;
 * the English `message` in the envelope is only a fallback.
 */
export const ERROR_CODES = [
  // generic HTTP
  'invalid',
  'parse_error',
  'not_authenticated',
  'authentication_failed',
  'permission_denied',
  'not_found',
  'method_not_allowed',
  'conflict',
  'payload_too_large',
  'unsupported_media_type',
  'throttled',
  'service_unavailable',
  'internal_error',
  // accounts & organizations
  'organization_required',
  'organization_pending',
  'organization_rejected',
  'quota_exhausted',
  'feature_disabled',
  // console access
  'module_required',
  'platform_admin_required',
  'self_access_locked',
  'self_delete',
  // domain
  'category_exists',
  'category_inactive',
  'category_in_use',
  'duplicate_expert',
  'duplicate_notice',
  'unknown_partition',
  'task_dispatch_failed',
  'document_rejected',
  'document_too_large',
  'unsupported_document',
  'upload_incomplete',
  'webhook_invalid',
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Field-level validation failure. `code` is a Zod issue code (e.g. `too_small`). */
export const fieldErrorSchema = z.object({
  path: z.string(),
  code: z.string(),
});
export type FieldError = z.infer<typeof fieldErrorSchema>;

/** The one error envelope every non-2xx API response uses. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    status: z.number().int(),
    requestId: z.string().optional(),
    retryAfterSeconds: z.number().int().nonnegative().optional(),
    fields: z.array(fieldErrorSchema).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

/**
 * Normalises a caught value into an Error.
 *
 * The compiler types every `catch` binding as `unknown`; this adapter is the
 * one sanctioned place that keyword appears in the codebase. Everything past
 * it works with a real `Error`.
 */
// eslint-disable-next-line no-restricted-syntax -- the single catch-boundary adapter (docs/CONVENTIONS.md)
export function ensureError(caught: unknown): Error {
  if (caught instanceof Error) {
    return caught;
  }
  return new Error(typeof caught === 'string' ? caught : String(caught));
}
