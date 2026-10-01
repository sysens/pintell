// Writes schema.perm to the configured Permify tenant and prints the new
// schema version. Run from the repository root with `bun run authz:schema`
// (reads the root .env). Creates the tenant first when it does not exist.
import { ensureError } from '@pintell/contracts';
import { readFile } from 'node:fs/promises';

import { ensureTenant, writeSchema } from '../admin.js';
import { createPermifyTransport } from '../client.js';
import { authzConfigFromEnv } from '../config.js';

const SCHEMA_URL = new URL('../../schema.perm', import.meta.url);

async function main(): Promise<void> {
  const config = authzConfigFromEnv(process.env);
  const schema = await readFile(SCHEMA_URL, 'utf8');
  const transport = createPermifyTransport(config);

  const created = await ensureTenant(transport, config.tenantId, config.timeoutMs);
  if (created) {
    process.stdout.write(`Created Permify tenant "${config.tenantId}".\n`);
  }
  const version = await writeSchema(transport, config.tenantId, schema, config.timeoutMs);
  process.stdout.write(
    `Schema written to tenant "${config.tenantId}" at ${config.endpoint}: version ${version}\n`,
  );
}

try {
  await main();
} catch (error) {
  process.stderr.write(`push-schema failed: ${ensureError(error).message}\n`);
  process.exitCode = 1;
}
// permify-node offers no way to close its gRPC channel, and an open channel
// can keep the process alive; the work is done, so exit explicitly.
process.exit(process.exitCode ?? 0);
