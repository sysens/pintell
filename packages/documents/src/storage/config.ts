import { S3Client, type S3ClientConfig } from '@aws-sdk/client-s3';

/** Connection settings for an S3-compatible store: Cloudflare R2 in production, MinIO locally. */
export interface StorageConfig {
  /** e.g. `https://<account>.r2.cloudflarestorage.com` or `http://localhost:9000`. */
  readonly endpoint: string;
  /** `auto` for R2. */
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  /** MinIO needs path-style addressing; R2 accepts both. */
  readonly forcePathStyle: boolean;
}

/** S3 bucket naming rules (3–63 lower-case letters, digits, dots, hyphens). */
const BUCKET = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

/** Throws on a configuration that could never work; env parsing should already have caught it. */
export function assertStorageConfig(config: StorageConfig): void {
  const endpoint = URL.parse(config.endpoint);
  if (endpoint === null || (endpoint.protocol !== 'https:' && endpoint.protocol !== 'http:')) {
    throw new RangeError('storage endpoint must be an http(s) URL');
  }
  if (!BUCKET.test(config.bucket)) {
    throw new RangeError(`invalid bucket name: ${config.bucket}`);
  }
  if (config.region === '' || config.accessKeyId === '' || config.secretAccessKey === '') {
    throw new RangeError('storage region and credentials are required');
  }
}

export interface S3ClientExtras {
  /** Test seam: a request handler that never touches the network. */
  readonly requestHandler?: S3ClientConfig['requestHandler'];
}

/**
 * An S3 client for R2/MinIO.
 *
 * Checksums are computed only when an operation requires them. Since SDK
 * 3.729 the default is "when supported", which makes PutObject sign a CRC32
 * of the request body into presigned URLs — for a presigned PUT that is the
 * checksum of an empty body, and every browser upload then fails — and adds
 * checksum headers that S3-compatible stores do not all accept.
 */
export function createS3Client(config: StorageConfig, extras: S3ClientExtras = {}): S3Client {
  assertStorageConfig(config);
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    maxAttempts: 3,
    ...(extras.requestHandler === undefined ? {} : { requestHandler: extras.requestHandler }),
  });
}
