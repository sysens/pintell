// One HTTP stack before anything else loads (see fetch-runtime.ts).
import './fetch-runtime.js';

// Sentry must be initialised before Nest, Fastify and the database driver are
// loaded, so the application is imported dynamically, after this line has run.
import { sentry } from './instrument.js';

import { ensureError } from '@pintell/contracts';
import { EnvValidationError } from '@pintell/server-kit';
import { captureException } from '@sentry/nestjs';

try {
  const { bootstrap } = await import('./bootstrap.js');
  await bootstrap();
} catch (caught) {
  const error = ensureError(caught);
  // A configuration error is an operator's to fix: its message lists every invalid
  // variable (never their values). Anything else is reported with its stack.
  const report =
    error instanceof EnvValidationError ? error.message : (error.stack ?? error.message);
  process.stderr.write(`API failed to start: ${report}\n`);
  if (!(error instanceof EnvValidationError)) {
    captureException(error);
  }
  await sentry.flush(2000);
  process.exit(1);
}
