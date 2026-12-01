import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ensureError } from '@pintell/contracts';
import { createDatabase } from '@pintell/db';
import { DocumentFetcher } from '@pintell/documents/fetch';
import { createLogger, databaseEnv, type EnvSource, parseEnv } from '@pintell/server-kit';
import { DEFAULT_USER_AGENT } from '@pintell/sources';

import { SystemClock } from '../infra/clock.js';
import { RadarProjectHandler } from '../processors/radar/radar-project.handler.js';
import { HttpRadarSources } from '../processors/radar/radar-sources.js';
import { RefreshPanelCasesHandler } from '../processors/radar/radar-sweeps.handler.js';

/**
 * `bun run radar:run [--refresh] [--panel] P162263 [P181029 …]` — computes the
 * tender risk radar of the given World Bank projects now, in this process,
 * without the queue: an operator's repair, and the way to check a change to
 * the radar against a copy of the database. `--panel` reloads the Inspection
 * Panel register first; `--refresh` re-reads ISRs and estimates.
 */
export const USAGE = 'usage: radar:run [--refresh] [--panel] <project id>…';

export async function runRadarScript(
  argv: readonly string[],
  env: EnvSource,
  write: (text: string) => void,
): Promise<number> {
  const refresh = argv.includes('--refresh');
  const panel = argv.includes('--panel');
  const projects = argv.filter((arg) => /^P\d{6}$/.test(arg));
  if (projects.length === 0 && !panel) {
    write(`${USAGE}\n`);
    return 2;
  }
  const config = parseEnv(databaseEnv, env);
  const handle = createDatabase({
    url: config.DATABASE_URL,
    maxConnections: 2,
    applicationName: 'pintell-radar-run',
  });
  const log = createLogger({ service: 'radar-run', level: 'warn' });
  const clock = new SystemClock();
  const sources = new HttpRadarSources(env.UPSTREAM_USER_AGENT ?? DEFAULT_USER_AGENT);
  const fetcher = new DocumentFetcher({ userAgent: env.UPSTREAM_USER_AGENT ?? DEFAULT_USER_AGENT });
  const signal = new AbortController().signal;
  const context = (name: 'radar-project' | 'refresh-panel-cases', jobId: string) => ({
    queue: 'enrich' as const,
    name,
    jobId,
    requestId: 'radar-run',
    attempt: 1,
    log,
    signal,
  });
  try {
    if (panel) {
      const result = await new RefreshPanelCasesHandler(handle.db, sources, clock).handle(
        {},
        context('refresh-panel-cases', 'panel'),
      );
      write(`panel: ${JSON.stringify(result)}\n`);
    }
    const handler = new RadarProjectHandler(handle.db, fetcher, sources, clock);
    for (const projectId of projects) {
      const result = await handler.handle(
        { projectId, refresh },
        context('radar-project', projectId),
      );
      write(`${projectId}: ${JSON.stringify(result)}\n`);
    }
    return 0;
  } finally {
    await handle.close();
  }
}

const invokedDirectly =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  runRadarScript(process.argv.slice(2), process.env, (text) => process.stdout.write(text)).then(
    (code) => {
      process.exitCode = code;
    },
    (caught: Error) => {
      const error = ensureError(caught);
      process.stderr.write(`radar run failed: ${error.name}: ${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
