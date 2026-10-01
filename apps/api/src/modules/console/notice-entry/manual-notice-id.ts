import { randomBytes } from 'node:crypto';

import {
  isSyncedSource,
  MANUAL_NOTICE_ID_PREFIX,
  type NoticeSource,
  noticeIdForBankNumber,
} from '@pintell/contracts';

/** Crockford's base32: no I, L, O or U, so an id read aloud or retyped survives. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Ten characters, fifty bits: collisions are refused by the primary key, never expected. */
const LENGTH = 10;

/** A fresh `MAN-` id from `bytes` random bytes (at least `LENGTH`). */
export function manualNoticeId(bytes: Uint8Array = randomBytes(LENGTH)): string {
  const token = Array.from({ length: LENGTH }, (_, index) =>
    ALPHABET.charAt((bytes[index] ?? 0) % ALPHABET.length),
  ).join('');
  return `${MANUAL_NOTICE_ID_PREFIX}${token}`;
}

export type NoticeIdChoice =
  { readonly ok: true; readonly id: string; readonly bank: boolean } | { readonly ok: false };

/**
 * The id a new manual notice takes: the id the bank's own sync writes when
 * the operator gives a synced bank's notice number (so the sync later updates
 * this row instead of adding a second one), otherwise a fresh `MAN-` id.
 */
export function chooseNoticeId(
  source: NoticeSource,
  bankNoticeNumber: string | null,
  fresh: () => string = () => manualNoticeId(),
): NoticeIdChoice {
  if (bankNoticeNumber === null) {
    return { ok: true, id: fresh(), bank: false };
  }
  if (!isSyncedSource(source)) {
    return { ok: false };
  }
  const id = noticeIdForBankNumber(source, bankNoticeNumber);
  return id === null ? { ok: false } : { ok: true, id, bank: true };
}
