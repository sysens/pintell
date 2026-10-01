import { AppError } from '../../common/errors/app-error.js';
import { isUuid } from './active-organization.js';

/** A position in a newest-first list: the row it follows. */
export interface Cursor {
  readonly at: Date;
  readonly id: string;
}

/** Opaque to clients: the anchor row's instant and id, base64url. */
export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(`${cursor.at.toISOString()}|${cursor.id}`, 'utf8').toString('base64url');
}

/** 400 `invalid` on anything this server did not mint. */
export function decodeCursor(raw: string | undefined): Cursor | null {
  if (raw === undefined) {
    return null;
  }
  const [at = '', id = '', ...rest] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  const instant = new Date(at);
  if (rest.length > 0 || !isUuid(id) || Number.isNaN(instant.getTime())) {
    throw new AppError('invalid', 400, 'The cursor is not valid.', {
      fields: [{ path: 'cursor', code: 'invalid_format' }],
    });
  }
  return { at: instant, id };
}
