import { TransactionRollbackError } from 'drizzle-orm';
import { inject } from 'vitest';

import { createDatabase, type Database, type DatabaseHandle, type Transaction } from '../client.js';

/**
 * The run's throwaway database (`it-global-setup.ts`). Undefined in the
 * regular test run, which is how integration tests skip there.
 */
export const IT_DATABASE_URL = inject('itDatabaseUrl');

export function openItDatabase(maxConnections = 4): DatabaseHandle {
  if (IT_DATABASE_URL === undefined) {
    throw new Error('integration tests run through vitest.int.config.ts');
  }
  return createDatabase({ url: IT_DATABASE_URL, maxConnections, applicationName: 'pintell-it' });
}

/** Runs `work` in a transaction that is always rolled back, so tests cannot see each other. */
export async function rolledBack(
  db: Database,
  work: (tx: Transaction) => Promise<void>,
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await work(tx);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) {
      throw error;
    }
  }
}
