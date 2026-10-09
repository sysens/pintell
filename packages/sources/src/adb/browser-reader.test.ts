import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { afterEach, describe, expect, it } from 'vitest';

import { AdbBrowserReader } from './browser-reader.js';

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function goneWithin(pid: number, ms: number): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (!alive(pid)) {
      return true;
    }
    await delay(100);
  }
  return !alive(pid);
}

/**
 * A stand-in for the Python helper: it starts a long-lived child of its own —
 * the "browser" — writes its pid down, and never answers.
 */
async function hangingHelper(dir: string): Promise<{ script: string; pidFile: string }> {
  const pidFile = join(dir, 'browser.pid');
  const script = join(dir, 'helper.mjs');
  await writeFile(
    script,
    `import { spawn } from 'node:child_process';
     import { writeFileSync } from 'node:fs';
     const browser = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
     writeFileSync(${JSON.stringify(pidFile)}, String(browser.pid));
     setInterval(() => {}, 1000);`,
  );
  return { script, pidFile };
}

async function browserPid(pidFile: string): Promise<number> {
  for (let tries = 0; tries < 50; tries += 1) {
    const text = await readFile(pidFile, 'utf8').catch(() => '');
    if (text !== '') {
      return Number(text);
    }
    await delay(100);
  }
  throw new Error('the stand-in browser never started');
}

describe('AdbBrowserReader', () => {
  const dirs: string[] = [];

  afterEach(async () => {
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('ends the helper and the browser it started when the page budget runs out', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'adb-browser-'));
    dirs.push(dir);
    const { script, pidFile } = await hangingHelper(dir);
    const reader = new AdbBrowserReader({
      scriptPath: script,
      python: process.execPath,
      pageTimeoutMs: 750,
    });
    const reading = reader.readMany(['12345-001']);
    const pid = await browserPid(pidFile);
    await expect(reading).rejects.toMatchObject({ reason: 'timeout' });
    expect(await goneWithin(pid, 10_000)).toBe(true);
  }, 20_000);

  it('ends the whole tree when the job is cancelled', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'adb-browser-'));
    dirs.push(dir);
    const { script, pidFile } = await hangingHelper(dir);
    const reader = new AdbBrowserReader({ scriptPath: script, python: process.execPath });
    const cancel = new AbortController();
    const reading = reader.readMany(['12345-001'], cancel.signal);
    const pid = await browserPid(pidFile);
    cancel.abort();
    await expect(reading).rejects.toMatchObject({ reason: 'aborted' });
    expect(await goneWithin(pid, 10_000)).toBe(true);
  }, 20_000);
});
