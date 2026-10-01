import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { contentDisposition } from './filename.js';
import type { DownloadOptions, ObjectUploadRequest, PresignedUpload } from './object-types.js';

/** Downloads are handed out for minutes, not hours: a leaked link should die quickly. */
export const DEFAULT_DOWNLOAD_TTL_SECONDS = 300;
export const DEFAULT_UPLOAD_TTL_SECONDS = 600;
const MAX_TTL_SECONDS = 3600;

/** Stored types a browser would execute; they are served back as plain text. */
const ACTIVE_CONTENT =
  /^(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml)\b/i;
const ACTIVE_SUFFIX = /\.(?:html?|xhtml|svg|xml)$/i;

function ttl(seconds: number | undefined, fallback: number): number {
  const value = seconds ?? fallback;
  if (!Number.isInteger(value) || value < 1 || value > MAX_TTL_SECONDS) {
    throw new RangeError(`presign expiry must be 1–${MAX_TTL_SECONDS} seconds`);
  }
  return value;
}

/** See `ObjectStore.presignDownload`. Async so that a bad expiry rejects rather than throws. */
export async function signDownload(
  client: S3Client,
  bucket: string,
  key: string,
  options: DownloadOptions,
): Promise<string> {
  const active = ACTIVE_SUFFIX.test(key) || ACTIVE_CONTENT.test(options.contentType ?? '');
  const contentType = active ? 'text/plain; charset=utf-8' : options.contentType;
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: contentDisposition(options.filename, 'inline'),
    ...(contentType === undefined ? {} : { ResponseContentType: contentType }),
  });
  return await getSignedUrl(client, command, {
    expiresIn: ttl(options.expiresInSeconds, DEFAULT_DOWNLOAD_TTL_SECONDS),
  });
}

/** See `ObjectStore.presignObjectUpload`. */
export async function signUpload(
  client: S3Client,
  bucket: string,
  request: ObjectUploadRequest,
): Promise<PresignedUpload> {
  if (!Number.isSafeInteger(request.contentLength) || request.contentLength < 1) {
    throw new RangeError('contentLength must be a positive integer');
  }
  const expiresIn = ttl(request.expiresInSeconds, DEFAULT_UPLOAD_TTL_SECONDS);
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: request.key,
    ContentType: request.contentType,
    ContentLength: request.contentLength,
  });
  const url = await getSignedUrl(client, command, {
    expiresIn,
    signableHeaders: new Set(['content-type', 'content-length']),
  });
  return {
    method: 'PUT',
    url,
    key: request.key,
    headers: {
      'content-type': request.contentType,
      'content-length': String(request.contentLength),
    },
    expiresAt: new Date(Date.now() + expiresIn * 1000),
  };
}
