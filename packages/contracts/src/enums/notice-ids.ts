import type { SyncedSource } from './tenders.js';

/*
 * The notice ids each synced bank's adapter writes. The adapters build their
 * ids with `bankNoticeId`, and an operator who enters a bank's notice by hand
 * gets exactly the id that bank's next sync would write, so the sync updates
 * the same row instead of adding a second one. Kept here, beside the enums,
 * because the API (which never imports the adapters) and the console form
 * need the same rule.
 */

/** What precedes a bank's own notice number in the ids its adapter writes. */
export const BANK_NOTICE_ID_PREFIXES: Readonly<Record<SyncedSource, string>> = {
  // The World Bank's own notice ids (`OP00459233`) are stored as published.
  worldbank: 'OP',
  // ADB's CSRN id and EBRD's `displayNoticeId` share one key space with them.
  adb: 'ADB-CSRN-',
  ebrd: 'EBRD-',
  aiib: 'AIIB-',
  // Mirror-only sources, as the IFI Aggregator (DevAid) writes their ids. Their
  // own keys are slugs or compound ids, not numbers, so none is in NUMBERED_SOURCES.
  ungm: 'UNGM-',
  isdb: 'ISDB-',
  afdb: 'AFDB-',
  ec: 'EC-',
  ted: 'TED-',
  iadb: 'IADB-',
  grantsgov: 'GGOV-',
};

/**
 * The synced banks that number their notices. AIIB publishes no notice number,
 * so its adapter keys a row by its content and an operator has no number to type.
 */
export const NUMBERED_SOURCES = [
  'worldbank',
  'adb',
  'ebrd',
] as const satisfies readonly SyncedSource[];
export type NumberedSource = (typeof NUMBERED_SOURCES)[number];

const NUMBERED: ReadonlySet<string> = new Set(NUMBERED_SOURCES);

export function isNumberedSource(source: string): source is NumberedSource {
  return NUMBERED.has(source);
}

/** Ids of notices entered by hand that no bank numbered (`MAN-7Q2K9D4XWE`). */
export const MANUAL_NOTICE_ID_PREFIX = 'MAN-';

/** Every bank numbers its notices with digits (a CSRN id, a display id, the World Bank's `OP` digits). */
const BANK_NUMBER = /^\d{1,40}$/u;

/** The id a bank's adapter gives the notice the bank numbers `number`. */
export function bankNoticeId(source: SyncedSource, number: string): string {
  return `${BANK_NOTICE_ID_PREFIXES[source]}${number}`;
}

/**
 * The id for a bank notice number as an operator typed it — bare (`120545`)
 * or as the id itself (`ADB-CSRN-120545`, `op00459233`); null when it is not
 * a number that bank uses.
 */
export function noticeIdForBankNumber(source: SyncedSource, typed: string): string | null {
  if (!isNumberedSource(source)) {
    return null;
  }
  const prefix = BANK_NOTICE_ID_PREFIXES[source];
  const compact = typed.replace(/\s+/gu, '').toUpperCase();
  const number = compact.startsWith(prefix) ? compact.slice(prefix.length) : compact;
  return BANK_NUMBER.test(number) ? bankNoticeId(source, number) : null;
}

/** The bank's own number inside an id its adapter wrote, or null for any other id. */
export function bankNumberOfNoticeId(source: SyncedSource, id: string): string | null {
  const prefix = BANK_NOTICE_ID_PREFIXES[source];
  if (!isNumberedSource(source) || !id.startsWith(prefix)) {
    return null;
  }
  const number = id.slice(prefix.length);
  return BANK_NUMBER.test(number) ? number : null;
}

export function isManualNoticeId(id: string): boolean {
  return id.startsWith(MANUAL_NOTICE_ID_PREFIX);
}
