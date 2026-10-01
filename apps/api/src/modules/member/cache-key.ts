import { type JsonValue, jsonValueSchema } from '@pintell/contracts';

/**
 * A validated query as a cache key: absent (undefined) filters dropped, so
 * `{ q: undefined }` and `{}` are one entry.
 */
export function cacheKeyOf(value: object): JsonValue {
  return jsonValueSchema.parse(JSON.parse(JSON.stringify(value)));
}
