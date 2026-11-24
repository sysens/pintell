import type { JsonObject, SyncedSource } from '@pintell/contracts';

import { remapStoredCsrn } from '../adb/remap.js';
import type { SourceNotice } from '../types.js';
import { remapStoredWorldBankNotice } from '../worldbank/remap.js';

/** Maps a stored notice again from its raw payload; null for a payload it cannot read. */
export type StoredNoticeRemapper = (raw: JsonObject) => SourceNotice | null;

/**
 * Each synced bank's re-mapper, as its adapter declares it: the backfill after
 * a change to how a bank's records map reads only what is stored.
 */
export const STORED_NOTICE_REMAPPERS: Readonly<Record<SyncedSource, StoredNoticeRemapper | null>> =
  {
    worldbank: remapStoredWorldBankNotice,
    adb: remapStoredCsrn,
    // EBRD notices state the plain opportunity only: there is nothing to re-map.
    ebrd: null,
    // AIIB rows are already complete static records, with no derived opportunity data.
    aiib: null,
    // Mirror-only sources: Pintell stores no raw payload of theirs to map again.
    ungm: null,
    isdb: null,
    afdb: null,
    ec: null,
    ted: null,
    iadb: null,
    grantsgov: null,
  };
