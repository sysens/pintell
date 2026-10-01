import { spawn } from 'node:child_process';

import { z } from 'zod';

import { UpstreamParseError, UpstreamTransportError } from '../errors.js';

const projectId = z.string().regex(/^\d{5}-\d{3}$/u);
const pageResult = z.object({
  id: projectId,
  html: z.string().nullable(),
  error: z.string().nullable(),
});
const RESULT_PREFIX = 'PINTELL_ADB_PAGE:';

export type BrowserPageResult = z.infer<typeof pageResult>;

/** A narrowly scoped browser reader. Callers supply only ADB project numbers. */
export interface AdbProjectPageReader {
  readMany(
    ids: readonly string[],
    signal?: AbortSignal,
  ): Promise<ReadonlyMap<string, BrowserPageResult>>;
}

export interface AdbBrowserOptions {
  readonly scriptPath: string;
  readonly python: string;
  readonly pageTimeoutMs?: number;
}

export class AdbBrowserReader implements AdbProjectPageReader {
  constructor(private readonly options: AdbBrowserOptions) {}

  async readMany(
    ids: readonly string[],
    signal?: AbortSignal,
  ): Promise<ReadonlyMap<string, BrowserPageResult>> {
    const unique = [...new Set(ids.map((id) => projectId.parse(id)))];
    if (unique.length === 0) return new Map();
    if (unique.length > 20) throw new RangeError('ADB browser batch exceeds 20 projects');
    const output = await runBrowser(
      this.options.python,
      [this.options.scriptPath, ...unique],
      unique.length,
      this.options.pageTimeoutMs ?? 50_000,
      signal,
    );
    const results = new Map<string, BrowserPageResult>();
    for (const line of output.split(/\r?\n/u).filter((value) => value.startsWith(RESULT_PREFIX))) {
      let parsed: ReturnType<typeof pageResult.safeParse>;
      try {
        parsed = pageResult.safeParse(JSON.parse(line.slice(RESULT_PREFIX.length)));
      } catch {
        throw new UpstreamParseError('adb', 'browser output', 'invalid JSON response');
      }
      if (!parsed.success || !unique.includes(parsed.data.id) || results.has(parsed.data.id)) {
        throw new UpstreamParseError('adb', 'browser output', 'invalid project response');
      }
      results.set(parsed.data.id, parsed.data);
    }
    if (results.size !== unique.length) {
      throw new UpstreamParseError('adb', 'browser output', 'missing project response');
    }
    return results;
  }
}

function runBrowser(
  command: string,
  args: readonly string[],
  count: number,
  pageTimeoutMs: number,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], {
      signal,
      timeout: (count + 1) * pageTimeoutMs,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const chunks: Buffer[] = [];
    let bytes = 0;
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > count * 1_100_000) {
        child.kill();
        reject(new UpstreamTransportError('adb', 'browser project pages', 'too_large'));
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-1000);
    });
    child.once('error', (error: Error) => {
      reject(
        new UpstreamTransportError(
          'adb',
          'browser project pages',
          signal?.aborted ? 'aborted' : 'network',
          error,
        ),
      );
    });
    child.once('close', (code) => {
      if (code !== 0) {
        reject(
          new UpstreamTransportError(
            'adb',
            'browser project pages',
            signal?.aborted ? 'aborted' : 'network',
            new Error(`browser exited ${code}: ${stderr}`),
          ),
        );
      } else {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
  });
}
