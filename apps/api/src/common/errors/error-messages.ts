import type { ErrorCode } from '@pintell/contracts';

/**
 * English fallback text per error code. Clients translate the code; this text is
 * what a log reader, a curl user or an untranslated client sees. It never carries
 * internal details (stack traces, SQL, upstream messages).
 */
export const ERROR_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  invalid: 'The request is invalid.',
  parse_error: 'The request body could not be parsed.',
  not_authenticated: 'Sign in to continue.',
  authentication_failed: 'The session token is invalid or has expired.',
  permission_denied: 'You do not have permission to perform this action.',
  not_found: 'The requested resource was not found.',
  method_not_allowed: 'This method is not allowed on this resource.',
  conflict: 'The request conflicts with the current state of the resource.',
  payload_too_large: 'The request body is too large.',
  unsupported_media_type: 'The request content type is not supported.',
  throttled: 'Too many requests. Try again later.',
  service_unavailable: 'The service is temporarily unavailable. Try again shortly.',
  internal_error: 'An unexpected error occurred.',
  organization_required: 'Select or create an organization to continue.',
  organization_pending: 'Your organization is awaiting review by an operator.',
  organization_rejected: 'Your organization was not approved.',
  quota_exhausted: 'Your organization has used its monthly allowance.',
  feature_disabled: 'This feature is not enabled.',
  module_required: 'You do not have access to this console module.',
  platform_admin_required: 'Only platform administrators can perform this action.',
  self_access_locked: 'You cannot remove your own access.',
  self_delete: 'You cannot delete your own account.',
  category_exists: 'A category with this name already exists.',
  category_inactive: 'This category is inactive.',
  category_in_use: 'This category is in use and cannot be deleted.',
  duplicate_expert: 'This expert already exists.',
  duplicate_notice: 'This notice already exists.',
  unknown_partition: 'The partition does not exist.',
  task_dispatch_failed: 'The task could not be queued. Try again shortly.',
  document_rejected: 'The document was rejected.',
  document_too_large: 'The document is too large.',
  unsupported_document: 'This document type is not supported.',
  upload_incomplete: 'The upload has not finished.',
  webhook_invalid: 'The webhook signature or payload is invalid.',
};
