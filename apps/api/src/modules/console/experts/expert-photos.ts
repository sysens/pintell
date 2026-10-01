import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  EXPERT_PHOTO_CONTENT_TYPES,
  type ExpertPhotoUploadBody,
  type ExpertPhotoUploadTicket,
  ensureError,
  MAX_EXPERT_PHOTO_BYTES,
} from '@pintell/contracts';
import {
  type CopyObjectResult,
  expertPhotoKey,
  inspectStoredImage,
  isExpertPhotoKeyFor,
  type ObjectHead,
  type ObjectStore,
  STAGED_EXPERT_PHOTO_PREFIX,
  type StoredImageInspection,
} from '@pintell/documents/storage';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, serviceUnavailable } from '../../../common/errors/app-error.js';
import type { LogSink } from '../../../common/logging/log-sink.js';
import { InjectObjectStore } from '../../../infrastructure/storage/storage.module.js';
import { invalidField } from '../shared/errors.js';

/** Photo links are shown right away; fifteen minutes outlives any page view. */
const PHOTO_URL_TTL_SECONDS = 900;
const PHOTO_TYPES: ReadonlySet<string> = new Set(EXPERT_PHOTO_CONTENT_TYPES);
/**
 * Largest width or height accepted. A profile photo never needs more, and a
 * few kilobytes of header can declare a canvas every viewer's browser would
 * then have to allocate; legacy Pillow refused such decompression bombs too.
 */
export const MAX_PHOTO_DIMENSION = 8192;
const MAX_PHOTO_MB = MAX_EXPERT_PHOTO_BYTES / (1024 * 1024);

export type PhotoStore = Pick<
  ObjectStore,
  | 'presignObjectUpload'
  | 'headObject'
  | 'getObjectStream'
  | 'copyObject'
  | 'presignDownload'
  | 'deleteObject'
>;

export function isStagedPhoto(photoKey: string): boolean {
  return photoKey.startsWith(STAGED_EXPERT_PHOTO_PREFIX);
}

const notUploaded = (): AppError =>
  invalidField('photoKey', 'upload_incomplete', 'The photo has not been uploaded.');
const notAPhoto = (): AppError =>
  invalidField('photoKey', 'unsupported', 'The photo must be a JPEG, PNG or WebP image.');
const tooLarge = (): AppError =>
  invalidField(
    'photoKey',
    'too_big',
    `The photo must be at most ${MAX_PHOTO_MB} MB and ${MAX_PHOTO_DIMENSION} pixels on each side.`,
  );

function unexpected(error: Error): AppError {
  return error instanceof AppError ? error : serviceUnavailable(error);
}

/**
 * Expert photos in object storage (L-53): presigned PUT straight from the
 * browser to `experts/photos/<expert id | new>/<uuid>`, with the size and type
 * signed in. A key sent back in an expert input is only accepted when it is
 * such a slot and the stored bytes are a JPEG, PNG or WebP (by magic bytes,
 * matching the type it was uploaded as) within the size and dimension caps —
 * never an arbitrary key, which could otherwise point a profile at a private
 * upload, and never bytes that merely claim to be an image.
 *
 * Storage rule: `experts/photos/new/` is staging. Saving an expert copies its
 * staged photo, server-side, to the expert's own folder and deletes the staged
 * object, so every stored photo belongs to exactly one expert and deleting one
 * expert cannot remove another's picture. Anything left under `new/` was
 * abandoned; the bucket's lifecycle rule expires that prefix after a day.
 */
@Injectable()
export class ExpertPhotos {
  constructor(
    @InjectObjectStore() private readonly store: PhotoStore,
    @InjectPinoLogger(ExpertPhotos.name) private readonly logger: LogSink,
  ) {}

  async ticket(
    body: ExpertPhotoUploadBody,
    expertId: string | null,
  ): Promise<ExpertPhotoUploadTicket> {
    try {
      const upload = await this.store.presignObjectUpload({
        key: expertPhotoKey(expertId ?? 'new', randomUUID()),
        contentType: body.contentType,
        contentLength: body.sizeBytes,
      });
      return {
        photoKey: upload.key,
        uploadUrl: upload.url,
        method: 'PUT',
        headers: { ...upload.headers },
        expiresAt: upload.expiresAt.toISOString(),
      };
    } catch (error) {
      throw serviceUnavailable(ensureError(error));
    }
  }

  /** Throws 400 on `photoKey` unless it is an uploaded photo in a slot usable by this expert. */
  async verify(photoKey: string, expertId: string | null): Promise<void> {
    if (!isExpertPhotoKeyFor(photoKey, expertId)) {
      throw invalidField('photoKey', 'invalid_key', 'Use the key returned by the photo upload.');
    }
    await this.inspect(photoKey);
  }

  /**
   * The key the expert keeps: a staged photo is copied into a fresh key of the
   * expert's own folder (the staged object is deleted by `discard` once the row
   * points at the copy); a key already in that folder is kept as it is. The
   * copy is conditional on the ETag just inspected, so bytes written to the
   * staged key after the check are never the ones kept.
   */
  async adopt(photoKey: string, expertId: string): Promise<string> {
    if (!isStagedPhoto(photoKey)) {
      return photoKey;
    }
    const head = await this.inspect(photoKey);
    const target = expertPhotoKey(expertId, randomUUID());
    let copy: CopyObjectResult;
    try {
      copy = await this.store.copyObject(photoKey, target, {
        overwrite: false,
        ...(head.etag === null ? {} : { sourceEtag: head.etag }),
      });
    } catch (error) {
      throw serviceUnavailable(ensureError(error));
    }
    if (copy.ok) {
      return target;
    }
    switch (copy.reason) {
      case 'source_missing':
        throw notUploaded();
      case 'source_changed':
        throw new AppError('conflict', 409, 'The photo changed while saving; upload it again.', {
          fields: [{ path: 'photoKey', code: 'changed' }],
        });
      case 'target_exists':
        throw serviceUnavailable(new Error(`photo copy target ${target} already exists`));
    }
  }

  /** A short-lived GET link; a key that cannot be signed shows as no photo (logged). */
  async url(photoKey: string | null): Promise<string | null> {
    if (photoKey === null) {
      return null;
    }
    try {
      return await this.store.presignDownload(photoKey, {
        filename: 'photo',
        expiresInSeconds: PHOTO_URL_TTL_SECONDS,
      });
    } catch (error) {
      this.logger.warn({ err: ensureError(error), photoKey }, 'expert photo link not signed');
      return null;
    }
  }

  /** Best effort after no row points at it; an orphan is logged, not fatal. */
  async discard(photoKey: string): Promise<void> {
    try {
      await this.store.deleteObject(photoKey);
    } catch (error) {
      this.logger.warn({ err: ensureError(error), photoKey }, 'expert photo not deleted');
    }
  }

  /**
   * The stored object as it is now: present, within the byte cap, declared as
   * a photo type, and — read from its own header, a few kilobytes — really
   * that format, with dimensions inside the cap.
   */
  private async inspect(photoKey: string): Promise<ObjectHead> {
    let head: ObjectHead | null;
    let inspection: StoredImageInspection;
    try {
      head = await this.store.headObject(photoKey);
      if (head === null) {
        throw notUploaded();
      }
      if (head.contentType === null || !PHOTO_TYPES.has(head.contentType)) {
        throw notAPhoto();
      }
      if (head.size > MAX_EXPERT_PHOTO_BYTES) {
        throw tooLarge();
      }
      inspection = await inspectStoredImage(this.store, photoKey, MAX_EXPERT_PHOTO_BYTES);
    } catch (error) {
      throw unexpected(ensureError(error));
    }
    if (!inspection.ok) {
      throw inspection.reason === 'missing' ? notUploaded() : notAPhoto();
    }
    const { image } = inspection;
    if (image.contentType !== head.contentType) {
      throw notAPhoto();
    }
    if (image.width > MAX_PHOTO_DIMENSION || image.height > MAX_PHOTO_DIMENSION) {
      throw tooLarge();
    }
    return head;
  }
}
