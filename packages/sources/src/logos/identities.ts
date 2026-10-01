import type { SyncedSource } from '@pintell/contracts';

import { ADB_IDENTITY } from '../adb/identity.js';
import { AIIB_IDENTITY } from '../aiib/identity.js';
import { EBRD_IDENTITY } from '../ebrd/identity.js';
import { WORLD_BANK_IDENTITY } from '../worldbank/identity.js';
import type { BankIdentity } from './identity.js';

/** Every synced bank's identity, as its adapter declares it; a new bank must add its own. */
export const BANK_IDENTITIES: Readonly<Record<SyncedSource, BankIdentity>> = {
  worldbank: WORLD_BANK_IDENTITY,
  adb: ADB_IDENTITY,
  ebrd: EBRD_IDENTITY,
  aiib: AIIB_IDENTITY,
};
