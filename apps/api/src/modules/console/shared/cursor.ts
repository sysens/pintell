import { isoDateTimeSchema } from '@pintell/contracts';
import { z } from 'zod';

import { AppError } from '../../../common/errors/app-error.js';

/**
 * Keyset position in a newest-first stream: the last row's instant and id.
 * Opaque to clients (base64url JSON); a tampered or foreign cursor is a 400,
 * never a silently different page.
 */
export interface StreamPosition {
  readonly at: Date;
  readonly id: string;
}

const positionSchema = z.object({
  at: isoDateTimeSchema,
  id: z.string().min(1).max(64),
});

export function encodeCursor(position: StreamPosition): string {
  const json = JSON.stringify({ at: position.at.toISOString(), id: position.id });
  return Buffer.from(json, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | undefined): StreamPosition | null {
  if (cursor === undefined) {
    return null;
  }
  try {
    const parsed = positionSchema.safeParse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')),
    );
    if (parsed.success) {
      return { at: new Date(parsed.data.at), id: parsed.data.id };
    }
  } catch {
    // Not JSON: reported below like any other malformed cursor.
  }
  throw new AppError('invalid', 400, 'The cursor is not valid for this list.', {
    fields: [{ path: 'cursor', code: 'invalid_format' }],
  });
}

/**
 * One page of a stream fetched with `limit + 1` rows: the extra row only says
 * another page exists, and the cursor points at the last row shown.
 */
export function cursorPage<Row, Item>(
  rows: readonly Row[],
  limit: number,
  position: (row: Row) => StreamPosition,
  toItem: (row: Row) => Item,
): { items: Item[]; nextCursor: string | null } {
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map(toItem),
    nextCursor: rows.length > limit && last !== undefined ? encodeCursor(position(last)) : null,
  };
}
