import { isApiRequestError } from '@pintell/api-client';

/** Why the API refused the expert's photo (`fields[].code` on `photoKey`). */
export const PHOTO_ISSUES = [
  'unsupported',
  'too_big',
  'upload_incomplete',
  'in_use',
  'changed',
] as const;
export type PhotoIssue = (typeof PHOTO_ISSUES)[number];

const isPhotoIssue = (code: string): code is PhotoIssue =>
  PHOTO_ISSUES.some((issue) => issue === code);

/**
 * The photo problem behind a failed save, or null when the failure is about something
 * else. The generic error code (`invalid`, `conflict`) cannot tell an operator that the
 * file is not an image or that another expert already uses it; the field code can.
 */
export function photoIssueOf(error: Error): PhotoIssue | null {
  if (!isApiRequestError(error)) {
    return null;
  }
  const field = error.fields.find((entry) => entry.path === 'photoKey');
  return field !== undefined && isPhotoIssue(field.code) ? field.code : null;
}
