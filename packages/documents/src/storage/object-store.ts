import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3ServiceException,
  type S3Client,
} from '@aws-sdk/client-s3';

import { sha256Hex } from '../internal/hash.js';
import { createS3Client, type S3ClientExtras, type StorageConfig } from './config.js';
import { contentKey, uploadKey } from './keys.js';
import type {
  CopyObjectOptions,
  CopyObjectResult,
  DownloadOptions,
  ObjectHead,
  ObjectStream,
  ObjectUploadRequest,
  PresignedUpload,
  PresignUploadResult,
  StoredObject,
  UploadRequest,
  UploadVerification,
} from './object-types.js';
import { signDownload, signUpload } from './presigner.js';
import { checkUploadRequest } from './uploads.js';

function statusOf(error: Error): number | undefined {
  return error instanceof S3ServiceException ? error.$metadata.httpStatusCode : undefined;
}

/** `x-amz-copy-source` is `<bucket>/<key>` with the key URL-encoded (the SDK sends it as given). */
function copySource(bucket: string, key: string): string {
  return `${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/** Content-addressed document bytes and browser uploads in R2 (MinIO locally). */
export class ObjectStore {
  readonly #client: S3Client;
  readonly #bucket: string;

  constructor(client: S3Client, bucket: string) {
    this.#client = client;
    this.#bucket = bucket;
  }

  static fromConfig(config: StorageConfig, extras: S3ClientExtras = {}): ObjectStore {
    return new ObjectStore(createS3Client(config, extras), config.bucket);
  }

  /**
   * Stores bytes under their SHA-256 and skips the upload when they are
   * already there. The existence check is followed by a conditional write
   * (`If-None-Match: *`), so two workers storing the same file at once cannot
   * both write it; the loser's 412 is the same answer as "already stored".
   * An object of the wrong size under a content key is corrupt and is replaced.
   * `keyFor` keeps content-addressed bytes outside `documents/` (bank logos).
   */
  async putContent(
    bytes: Uint8Array,
    options: {
      readonly suffix: string;
      readonly contentType: string;
      readonly keyFor?: (sha256: string, suffix: string) => string;
    },
  ): Promise<StoredObject> {
    const sha256 = sha256Hex(bytes);
    const key = (options.keyFor ?? contentKey)(sha256, options.suffix);
    const existing = await this.headObject(key);
    if (existing?.size === bytes.byteLength) {
      return { key, sha256, size: bytes.byteLength, created: false };
    }
    try {
      await this.#client.send(
        new PutObjectCommand({
          Bucket: this.#bucket,
          Key: key,
          Body: bytes,
          ContentType: options.contentType,
          ContentLength: bytes.byteLength,
          // Transport integrity: the store rejects a body that does not hash to this.
          ContentMD5: createHash('md5').update(bytes).digest('base64'),
          Metadata: { sha256 },
          ...(existing === null ? { IfNoneMatch: '*' } : {}),
        }),
      );
    } catch (error) {
      if (error instanceof Error && statusOf(error) === 412) {
        return { key, sha256, size: bytes.byteLength, created: false };
      }
      throw error;
    }
    return { key, sha256, size: bytes.byteLength, created: true };
  }

  /** Size and type of an object, or `null` when it does not exist. */
  async headObject(key: string): Promise<ObjectHead | null> {
    try {
      const head = await this.#client.send(
        new HeadObjectCommand({ Bucket: this.#bucket, Key: key }),
      );
      return {
        size: head.ContentLength ?? 0,
        contentType: head.ContentType ?? null,
        etag: head.ETag ?? null,
        lastModified: head.LastModified ?? null,
      };
    } catch (error) {
      if (error instanceof Error && statusOf(error) === 404) {
        return null;
      }
      throw error;
    }
  }

  /** The object's bytes as a Node stream, or `null` when it does not exist. */
  async getObjectStream(key: string): Promise<ObjectStream | null> {
    try {
      const object = await this.#client.send(
        new GetObjectCommand({ Bucket: this.#bucket, Key: key }),
      );
      if (!(object.Body instanceof Readable)) {
        throw new TypeError('object body is not a Node stream');
      }
      return {
        body: object.Body,
        size: object.ContentLength ?? null,
        contentType: object.ContentType ?? null,
      };
    } catch (error) {
      if (error instanceof Error && statusOf(error) === 404) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Server-side copy within the bucket (S3 CopyObject): the bytes never pass
   * through this process, and the metadata, content type included, is copied
   * with them. Whether an existing target is replaced is the caller's explicit
   * choice (`overwrite`); a store that does not implement conditional copies
   * ignores `If-None-Match`, so a key that must never be replaced should also
   * be fresh, as photo copies are. Outcomes a caller can act on are results;
   * anything else (credentials, network) throws.
   */
  async copyObject(
    sourceKey: string,
    targetKey: string,
    options: CopyObjectOptions,
  ): Promise<CopyObjectResult> {
    if (sourceKey === targetKey) {
      throw new RangeError('copyObject needs two different keys');
    }
    try {
      const output = await this.#client.send(
        new CopyObjectCommand({
          Bucket: this.#bucket,
          Key: targetKey,
          CopySource: copySource(this.#bucket, sourceKey),
          MetadataDirective: 'COPY',
          ...(options.sourceEtag === undefined ? {} : { CopySourceIfMatch: options.sourceEtag }),
          ...(options.overwrite ? {} : { IfNoneMatch: '*' }),
        }),
      );
      return { ok: true, etag: output.CopyObjectResult?.ETag ?? null };
    } catch (error) {
      if (!(error instanceof Error)) {
        throw error;
      }
      if (statusOf(error) === 404 && error.name !== 'NoSuchBucket') {
        return { ok: false, reason: 'source_missing' };
      }
      if (statusOf(error) === 412) {
        return { ok: false, reason: await this.#failedPrecondition(targetKey, options) };
      }
      throw error;
    }
  }

  /** Deletes an object. Deleting a missing object succeeds (S3 semantics). */
  async deleteObject(key: string): Promise<void> {
    await this.#client.send(new DeleteObjectCommand({ Bucket: this.#bucket, Key: key }));
  }

  /**
   * A short-lived GET URL that opens the document inline under a safe name.
   * Types a browser would execute (HTML, SVG, XML — mirrored pages are stored
   * as HTML) are served as `text/plain`, so a hostile page cannot run under
   * the bucket's origin.
   */
  presignDownload(key: string, options: DownloadOptions): Promise<string> {
    return signDownload(this.#client, this.#bucket, key, options);
  }

  /**
   * A presigned PUT for a direct browser → R2 upload.
   *
   * R2 does not implement S3 POST policies, so the usual way of bounding an
   * upload's size (`content-length-range`) is unavailable. Instead the declared
   * `Content-Length` and `Content-Type` are signed into the URL: a body of any
   * other size or type fails the signature and is rejected by R2 itself.
   * Browsers derive `Content-Length` from the body, so the file the user picked
   * must be the size the API was told. The worker still re-checks with
   * `verifyUpload` before trusting the object.
   */
  async presignUpload(request: UploadRequest): Promise<PresignUploadResult> {
    const check = checkUploadRequest(request.contentType, request.contentLength);
    if (!check.ok) {
      return check;
    }
    const upload = await this.presignObjectUpload({
      key: uploadKey(request.organizationId, request.documentId),
      contentType: request.contentType,
      contentLength: request.contentLength,
      ...(request.expiresInSeconds === undefined
        ? {}
        : { expiresInSeconds: request.expiresInSeconds }),
    });
    return { ok: true, upload };
  }

  /**
   * A presigned PUT to a key the caller chose (e.g. `expertPhotoKey`), with the
   * same signed `Content-Length` and `Content-Type` as `presignUpload`. The
   * caller owns the key and the type/size policy; nothing here checks either.
   */
  presignObjectUpload(request: ObjectUploadRequest): Promise<PresignedUpload> {
    return signUpload(this.#client, this.#bucket, request);
  }

  /** Post-upload check: the object exists with the declared size and type. */
  async verifyUpload(
    key: string,
    expected: { readonly size: number; readonly contentType: string },
  ): Promise<UploadVerification> {
    const head = await this.headObject(key);
    if (head === null) {
      return { ok: false, reason: 'missing' };
    }
    if (head.size !== expected.size) {
      return { ok: false, reason: 'size_mismatch' };
    }
    if (head.contentType !== expected.contentType) {
      return { ok: false, reason: 'type_mismatch' };
    }
    return { ok: true, head };
  }

  /** Which condition of a copy answered 412; only when both were sent is the target asked. */
  async #failedPrecondition(
    targetKey: string,
    options: CopyObjectOptions,
  ): Promise<'source_changed' | 'target_exists'> {
    if (options.overwrite) {
      return 'source_changed';
    }
    if (options.sourceEtag === undefined) {
      return 'target_exists';
    }
    return (await this.headObject(targetKey)) === null ? 'source_changed' : 'target_exists';
  }
}
