import type { JsonObject, JsonValue } from '@pintell/contracts';

export function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One field of a before/after record; `field` is null when the whole value changed. */
export interface ChangeRow {
  readonly field: string | null;
  readonly before: JsonValue | undefined;
  readonly after: JsonValue | undefined;
  readonly changed: boolean;
}

export interface BeforeAfter {
  readonly rows: readonly ChangeRow[];
  /** Keys recorded next to `before`/`after` (a note, ids), or null when there are none. */
  readonly rest: JsonObject | null;
}

function same(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function objectOrAbsent(value: JsonValue | undefined): boolean {
  return value === undefined || value === null || isJsonObject(value);
}

/**
 * Reads `changes` as a before/after record when it has either key: field by field when
 * both sides are objects (a missing or null side is an empty object: created or deleted),
 * as one row otherwise. Returns null for metadata of any other shape.
 */
export function beforeAfter(changes: JsonObject): BeforeAfter | null {
  if (!Object.hasOwn(changes, 'before') && !Object.hasOwn(changes, 'after')) {
    return null;
  }
  const { before, after } = changes;
  const restEntries = Object.entries(changes).filter(
    ([key]) => key !== 'before' && key !== 'after',
  );
  const rest = restEntries.length === 0 ? null : Object.fromEntries(restEntries);

  if (
    objectOrAbsent(before) &&
    objectOrAbsent(after) &&
    (isJsonObject(before) || isJsonObject(after))
  ) {
    const from: JsonObject = isJsonObject(before) ? before : {};
    const to: JsonObject = isJsonObject(after) ? after : {};
    const fields = [...new Set([...Object.keys(from), ...Object.keys(to)])];
    return {
      rows: fields.map((field) => ({
        field,
        before: from[field],
        after: to[field],
        changed: !same(from[field], to[field]),
      })),
      rest,
    };
  }
  return { rows: [{ field: null, before, after, changed: !same(before, after) }], rest };
}
