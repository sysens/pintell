import { ensureError } from '@pintell/contracts';

import { readDatabaseUrl } from './env.js';
import { isLockTimeout, MIGRATION_DEFAULTS, runMigrations } from './run-migrations.js';

// Applies every pending migration in ./migrations. Run as a one-off job before
// a release takes traffic (docs/DEPLOYMENT.md, "Migrations"). How it waits for
// locks while the previous release keeps serving: run-migrations.ts.

function reportRetry(attempt: number, delayMs: number): void {
  process.stderr.write(
    `Attempt ${attempt} of ${MIGRATION_DEFAULTS.attempts}: a lock was not granted within ` +
      `${MIGRATION_DEFAULTS.lockTimeoutMs} ms and nothing was applied; ` +
      `trying again in ${delayMs / 1000} s.\n`,
  );
}

try {
  await runMigrations({ url: readDatabaseUrl(process.env), onRetry: reportRetry });
  process.stdout.write('Migrations applied.\n');
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`Migration failed: ${failure.stack ?? failure.message}\n`);
  if (isLockTimeout(failure)) {
    process.stderr.write(
      'Every attempt timed out waiting for a lock and nothing was applied: a long query ' +
        'holds a table the migrations alter (docs/RUNBOOK.md, "Deploy failed").\n',
    );
  }
  process.exitCode = 1;
}
