import { ensureError } from '@pintell/contracts';

import { createS3Client } from './config.js';
import {
  applyLifecycle,
  detectStorageProvider,
  isUnchanged,
  type LifecyclePlan,
  lifecycleRulesFor,
  type StorageProvider,
} from './lifecycle.js';
import { readStorageConfig } from './storage-env.js';

// Applies the documents bucket's lifecycle (lifecycle.ts) from the S3_* variables.
// Idempotent: an unchanged bucket is not written. R2 needs an "Admin Read & Write" token
// for bucket configuration; the apps' object-scoped token is refused (docs/DEPLOYMENT.md).
//   --check                  print the difference and exit 1 if there is one; write nothing
//   --provider=r2|s3|minio   override the provider detected from S3_ENDPOINT

const PROVIDERS: readonly StorageProvider[] = ['r2', 's3', 'minio'];

interface Options {
  readonly check: boolean;
  readonly provider: StorageProvider | null;
}

function isProvider(value: string): value is StorageProvider {
  return PROVIDERS.some((provider) => provider === value);
}

function parseArguments(argv: readonly string[]): Options {
  let check = false;
  let provider: StorageProvider | null = null;
  for (const argument of argv) {
    const [name, value] = argument.split('=', 2);
    if (name === '--check' && value === undefined) {
      check = true;
    } else if (name === '--provider' && value !== undefined && isProvider(value)) {
      provider = value;
    } else {
      throw new RangeError(`unknown argument ${argument} (use --check, --provider=r2|s3|minio)`);
    }
  }
  return { check, provider };
}

function describe(plan: LifecyclePlan): string {
  const parts = [
    plan.added.length > 0 ? `add ${plan.added.join(', ')}` : null,
    plan.changed.length > 0 ? `update ${plan.changed.join(', ')}` : null,
    plan.removed.length > 0 ? `remove ${plan.removed.join(', ')}` : null,
  ];
  return parts.filter((part) => part !== null).join('; ');
}

async function main(): Promise<number> {
  const options = parseArguments(process.argv.slice(2));
  const config = readStorageConfig(process.env);
  const provider = options.provider ?? detectStorageProvider(config.endpoint);
  const client = createS3Client(config);
  try {
    const target = `${config.bucket} (${provider})`;
    const outcome = await applyLifecycle(client, config.bucket, lifecycleRulesFor(provider), {
      dryRun: options.check,
    });
    if (isUnchanged(outcome.plan)) {
      process.stdout.write(`Lifecycle of ${target} is up to date.\n`);
      return 0;
    }
    if (!outcome.applied) {
      process.stdout.write(`Lifecycle of ${target} differs: ${describe(outcome.plan)}.\n`);
      return 1;
    }
    process.stdout.write(`Lifecycle of ${target} applied: ${describe(outcome.plan)}.\n`);
    return 0;
  } finally {
    client.destroy();
  }
}

try {
  process.exitCode = await main();
} catch (caught) {
  const failure = ensureError(caught);
  process.stderr.write(`Storage lifecycle failed: ${failure.message}\n`);
  process.exitCode = failure instanceof RangeError ? 2 : 1;
}
