import type { ErrorCode } from '@pintell/contracts';

/**
 * Field issue codes the API reports in `error.fields[].code`: Zod's issue
 * codes, plus `required` for a missing value.
 */
export const FIELD_ISSUE_CODES = [
  'required',
  'invalid_type',
  'too_small',
  'too_big',
  'invalid_format',
  'invalid_value',
  'not_multiple_of',
  'unrecognized_keys',
  'invalid_union',
  'invalid_key',
  'invalid_element',
  'custom',
] as const;
export type FieldIssueCode = (typeof FIELD_ISSUE_CODES)[number];

interface ErrorsShape {
  readonly code: Readonly<Record<ErrorCode, string>>;
  readonly field: Readonly<Record<FieldIssueCode, string>>;
  readonly client: Readonly<Record<string, string>>;
}

/** One message per API error code (clients translate `error.code`, never show `error.message`). */
export const errorsEn = {
  code: {
    invalid: 'The request was rejected as invalid. Check the highlighted fields.',
    parse_error: 'The request could not be read.',
    not_authenticated: 'Please sign in to continue.',
    authentication_failed: 'Your session could not be verified. Please sign in again.',
    permission_denied: 'You do not have permission for this action.',
    not_found: 'The requested record was not found.',
    method_not_allowed: 'This action is not supported here.',
    conflict: 'This record was changed in the meantime or already exists. Reload and try again.',
    payload_too_large: 'The request is too large.',
    unsupported_media_type: 'This content type is not supported.',
    throttled: 'Too many requests. Please wait a moment and try again.',
    service_unavailable: 'A service Pintell depends on is unavailable. Try again shortly.',
    internal_error: 'The server hit an unexpected error. Try again shortly.',
    organization_required: 'Choose or create an organization to continue.',
    organization_pending:
      'Your organization is waiting to be confirmed by an operator. We will let you know once it is.',
    organization_rejected:
      'Your organization was not approved. Contact us if you think that is a mistake.',
    quota_exhausted:
      'Your organization’s allowance for this month is used up. Ask an operator to raise the limit.',
    feature_disabled: 'This feature is switched off.',
    module_required: 'Your console role does not include this section.',
    platform_admin_required: 'Only a platform administrator can do this.',
    self_access_locked: 'You cannot remove your own access to this section.',
    self_delete: 'You cannot delete your own account.',
    category_exists: 'A category with this name already exists.',
    category_inactive: 'This category is deactivated.',
    category_in_use: 'This category is in use and cannot be deleted. Deactivate it instead.',
    duplicate_expert: 'This expert is already in the directory.',
    duplicate_notice: 'This tender is already in Pintell.',
    unknown_partition: 'This archive partition does not exist.',
    task_dispatch_failed: 'The background task could not be queued. Try again shortly.',
    document_rejected:
      'The document was refused: the link is not allowed or does not point to a document.',
    document_too_large: 'The document is too large.',
    unsupported_document: 'This file type cannot be read. Use PDF, DOCX, XLSX, HTML or plain text.',
    upload_incomplete: 'The upload did not finish. Upload the file again.',
    webhook_invalid: 'The webhook signature is not valid.',
  },
  field: {
    required: 'This field is required.',
    invalid_type: 'Enter a value of the right kind.',
    too_small: 'The value is too short or too small.',
    too_big: 'The value is too long or too large.',
    invalid_format: 'The format is not valid.',
    invalid_value: 'Choose one of the allowed values.',
    not_multiple_of: 'The value is not an allowed step.',
    unrecognized_keys: 'The form contains fields that are not allowed.',
    invalid_union: 'The value does not match any accepted form.',
    invalid_key: 'A key in this value is not valid.',
    invalid_element: 'An item in this list is not valid.',
    custom: 'The value is not valid.',
  },
  client: {
    network: 'Could not reach the server. Check your connection and try again.',
    timeout: 'The server took too long to answer. Try again.',
    http: 'The request failed with status {status}.',
    unexpected: 'Something went wrong.',
    requestId: 'Reference: {requestId}',
    retryAfter: 'You can try again in {seconds, plural, one {# second} other {# seconds}}.',
  },
} as const satisfies ErrorsShape;
