import { ensureError } from '@pintell/contracts';

import { createDatabase } from '../client.js';
import { seedReferenceData } from '../seed/run.js';
import { readDatabaseUrl } from './env.js';

// Loads reference data (expert taxonomy and categories, canonical requirement
// keys, the quota policy). Safe to run on every deploy: see seedReferenceData.

async function main(): Promise<void> {
  const handle = createDatabase({
    url: readDatabaseUrl(process.env),
    maxConnections: 1,
    applicationName: 'pintell-seed',
  });
  try {
    const summary = await seedReferenceData(handle.db);
    process.stdout.write(
      [
        `Expert types upserted: ${summary.expertTypes}`,
        `Expert categories added: ${summary.expertCategoriesInserted}`,
        `Requirement keys upserted: ${summary.requirementKeys}`,
        `Quota policy ${summary.quotaPolicyInserted ? 'created' : 'already present, left unchanged'}`,
      ].join('\n') + '\n',
    );
  } finally {
    await handle.close();
  }
}

try {
  await main();
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`Seed failed: ${failure.stack ?? failure.message}\n`);
  process.exitCode = 1;
}
