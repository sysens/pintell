import type { z } from 'zod';

function decode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * A dynamic route segment checked by a contract schema (`noticeIdSchema`, `idSchema`).
 * Notice ids may hold `:`, which links encode; the segment is decoded before the check.
 */
export function parseRouteId(schema: z.ZodType<string>, raw: string): string | null {
  const parsed = schema.safeParse(decode(raw));
  return parsed.success ? parsed.data : null;
}

/**
 * An optional query parameter checked by a contract schema. A repeated or invalid
 * parameter is ignored: it only ever adds context (a breadcrumb), never selects data.
 */
export function parseSearchParam(
  schema: z.ZodType<string>,
  raw: string | string[] | undefined,
): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const parsed = schema.safeParse(raw.trim());
  return parsed.success ? parsed.data : undefined;
}
