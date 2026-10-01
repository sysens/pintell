import { createHash } from 'node:crypto';

/**
 * Namespace of chunk ids — the legacy `POINT_NAMESPACE`. Its only job is to
 * keep these ids from colliding with any other UUIDv5 family. **Never change
 * it**: every chunk would get a new id and the next indexing run would insert
 * a second copy of the archive instead of overwriting the first.
 */
export const CHUNK_ID_NAMESPACE = '6f1c1f1e-6b3a-5a2c-9a70-2f0e51f4a1d2';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuidBytes(uuid: string): Buffer {
  if (!UUID.test(uuid)) {
    throw new RangeError(`not a UUID: ${uuid}`);
  }
  return Buffer.from(uuid.replaceAll('-', ''), 'hex');
}

function formatUuid(bytes: Buffer): string {
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * RFC 4122 §4.3 name-based UUID (version 5): SHA-1 over namespace + name, with
 * the version nibble set to 5 and the variant bits to `10`.
 */
export function uuidV5(namespace: string, name: string): string {
  const digest = createHash('sha1').update(uuidBytes(namespace)).update(name, 'utf8').digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  return formatUuid(bytes);
}

/**
 * The id of a source's chunk at `ordinal`. Derived, never allocated: re-indexing
 * a source upserts over its own rows, so running an indexing job twice costs
 * time and nothing else. (Rows with an ordinal past the new chunk count are the
 * caller's to delete.)
 */
export function chunkId(sourceKey: string, ordinal: number): string {
  if (sourceKey === '' || !Number.isInteger(ordinal) || ordinal < 0) {
    throw new RangeError('chunkId needs a source key and a non-negative integer ordinal');
  }
  return uuidV5(CHUNK_ID_NAMESPACE, `${sourceKey}|${ordinal}`);
}
