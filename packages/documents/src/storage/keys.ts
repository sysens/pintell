const SHA256_HEX = /^[0-9a-f]{64}$/;
const SUFFIX = /^(?:\.[a-z0-9]{1,10})?$/;
/** Clerk organization ids (`org_…`) and UUIDs both fit; nothing that could traverse a path does. */
const OPAQUE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Key of content-addressed bytes: `documents/<sha[0:2]>/<sha><suffix>`.
 *
 * Two URLs serving an identical file — common when a borrower re-uploads an
 * unchanged document under a new link — collapse onto one object, and a
 * re-fetch of the same document is a no-op. The two-character prefix keeps
 * listings and any per-prefix rate limits spread out.
 */
export function contentKey(sha256: string, suffix: string): string {
  if (!SHA256_HEX.test(sha256)) {
    throw new RangeError('sha256 must be 64 lower-case hex characters');
  }
  if (!SUFFIX.test(suffix)) {
    throw new RangeError(`invalid suffix: ${suffix}`);
  }
  return `documents/${sha256.slice(0, 2)}/${sha256}${suffix}`;
}

/**
 * Key a browser uploads to: `uploads/<organizationId>/<documentId>`.
 *
 * The organization is part of the key so that a presigned URL issued to one
 * organization can never address another's object. The upload is processed
 * in place and this stays its permanent key, so `uploads/` is not a staging
 * prefix: no lifecycle rule may expire it.
 */
export function uploadKey(organizationId: string, documentId: string): string {
  if (!OPAQUE_ID.test(organizationId) || !OPAQUE_ID.test(documentId)) {
    throw new RangeError('organization and document ids must be opaque tokens');
  }
  return `uploads/${organizationId}/${documentId}`;
}

/**
 * Key an organization's evidence document lives at: `evidence/<organizationId>/<documentId>`.
 * Apart from tender uploads: evidence is never processed as tender text, and
 * the organization in the key keeps one firm's presigned URL off another's.
 */
export function evidenceKey(organizationId: string, documentId: string): string {
  if (!OPAQUE_ID.test(organizationId) || !OPAQUE_ID.test(documentId)) {
    throw new RangeError('organization and document ids must be opaque tokens');
  }
  return `evidence/${organizationId}/${documentId}`;
}

/**
 * Key an operator uploads a public file for a notice they entered to:
 * `uploads/console/<documentId>`. Clerk organization ids all start with
 * `org_`, so the folder never meets an organization's; like `uploadKey` it is
 * the file's permanent home.
 */
export function consoleUploadKey(documentId: string): string {
  if (!OPAQUE_ID.test(documentId)) {
    throw new RangeError('document ids must be opaque tokens');
  }
  return `uploads/console/${documentId}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Every expert photo lives under this prefix (the object backup copies it). */
export const EXPERT_PHOTO_PREFIX = 'experts/photos/';

/**
 * Photos uploaded before their expert is saved. Saving copies the photo to the
 * expert's own folder, so whatever is still here a day later was abandoned and
 * the bucket lifecycle (`lifecycle.ts`) expires it.
 */
export const STAGED_EXPERT_PHOTO_PREFIX = `${EXPERT_PHOTO_PREFIX}new/`;

/**
 * Key of an expert photo: `experts/photos/<scope>/<photoId>`, where `scope` is
 * the expert's id, or `new` for a photo uploaded before the expert is saved.
 * The photo id is a fresh UUID, so a replaced photo never reuses a cached URL.
 */
export function expertPhotoKey(scope: string, photoId: string): string {
  if ((scope !== 'new' && !UUID.test(scope)) || !UUID.test(photoId)) {
    throw new RangeError('expert photo keys take a UUID (or `new`) and a UUID');
  }
  return `${EXPERT_PHOTO_PREFIX}${scope}/${photoId}`;
}

/** Whether `key` is an expert photo slot usable by `expertId` (its own, or a `new` one). */
export function isExpertPhotoKeyFor(key: string, expertId: string | null): boolean {
  const [root, folder, scope, photo, ...rest] = key.split('/');
  return (
    root === 'experts' &&
    folder === 'photos' &&
    (scope === 'new' || (expertId !== null && scope === expertId)) &&
    photo !== undefined &&
    UUID.test(photo) &&
    rest.length === 0
  );
}

/** Every bank logo lives under this prefix; the weekly refresh re-fetches them, so no backup copies it. */
export const SOURCE_LOGO_PREFIX = 'logos/';

const SOURCE_KEY = /^[a-z]{2,32}$/;

/**
 * Key of a bank's logo: `logos/<source>/<sha256><suffix>`. Content-addressed
 * per bank, so a new logo is a new key and a cached copy of the old one is
 * never served under the new name.
 */
export function sourceLogoKey(source: string, sha256: string, suffix: string): string {
  if (!SOURCE_KEY.test(source)) {
    throw new RangeError('source must be a lower-case source key');
  }
  if (!SHA256_HEX.test(sha256)) {
    throw new RangeError('sha256 must be 64 lower-case hex characters');
  }
  if (!SUFFIX.test(suffix)) {
    throw new RangeError(`invalid suffix: ${suffix}`);
  }
  return `${SOURCE_LOGO_PREFIX}${source}/${sha256}${suffix}`;
}
