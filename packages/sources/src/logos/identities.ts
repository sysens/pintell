import type { IngestedSource } from '@pintell/contracts';

import { ADB_IDENTITY } from '../adb/identity.js';
import { AIIB_IDENTITY } from '../aiib/identity.js';
import { EBRD_IDENTITY } from '../ebrd/identity.js';
import { WORLD_BANK_IDENTITY } from '../worldbank/identity.js';
import type { BankIdentity } from './identity.js';

/**
 * Every bank Pintell ingests itself, as its adapter declares it; a new adapter
 * must add its own. The mirror-only sources' logos arrive from the IFI Aggregator.
 */
export const BANK_IDENTITIES: Readonly<Record<IngestedSource, BankIdentity>> = {
  worldbank: WORLD_BANK_IDENTITY,
  adb: ADB_IDENTITY,
  ebrd: EBRD_IDENTITY,
  aiib: AIIB_IDENTITY,
};
