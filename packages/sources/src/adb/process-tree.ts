import { type ChildProcess, spawn } from 'node:child_process';

/**
 * Whether children are started as process-group leaders, so the whole group
 * — the helper and the Chromium it launched — can be signalled at once.
 * Windows has no process groups; its tree is ended with `taskkill /T`.
 */
export const GROUPED = process.platform !== 'win32';

/** After SIGTERM, how long the helper gets to stop its browser before the group is killed. */
export const TERMINATE_GRACE_MS = 5000;

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // ESRCH: the group is already gone, which is the point.
  }
}

/**
 * Ends a helper and every process it started. Killing the helper alone (the
 * default `child.kill()`, or spawn's `timeout` and `signal` options) left its
 * Chromium running: Python's default SIGTERM handling exits without running
 * `finally: browser.stop()`. So the group is asked to stop (the helper's own
 * handler then closes the browser), and anything still alive after the grace
 * is killed outright.
 */
export function endProcessTree(child: ChildProcess): void {
  const { pid } = child;
  if (pid === undefined) {
    return;
  }
  if (!GROUPED) {
    spawn('taskkill', ['/pid', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    }).once('error', () => {
      child.kill();
    });
    return;
  }
  signalGroup(pid, 'SIGTERM');
  // Whatever is left of the group then — the helper or a browser it lost — is killed.
  setTimeout(() => {
    signalGroup(pid, 'SIGKILL');
  }, TERMINATE_GRACE_MS).unref();
}
