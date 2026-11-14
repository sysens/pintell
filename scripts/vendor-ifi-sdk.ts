// Vendors the IFI Aggregator's consumer SDK (`@ifi/sdk`) and the two workspace
// packages it imports (`@ifi/crypto`, `@ifi/contracts`) as tarballs under
// vendor/ifi/. They are not published to any registry, and the `@ifi` scope on
// the public registry is not ours: the root `overrides` pin every `@ifi/*`
// name to these files, so nothing under that scope is ever fetched from npm.
//
// Reproducible from a commit: the aggregator is cloned at that commit
// (never its working tree, which may hold uncommitted edits or stale builds),
// installed from its own frozen lockfile, built, and packed with `bun pm pack`,
// whose output is byte-identical for identical input. The commit's short SHA
// is part of every file name, so an update changes the paths the lockfile pins.
//
//   bun scripts/vendor-ifi-sdk.ts [--from ../ifi-aggregator] [--ref HEAD]
//   bun install, then commit vendor/ifi with every manifest it changed and bun.lock
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const VENDOR = join(ROOT, 'vendor', 'ifi');
/** Build order: each package's workspace dependencies come first. */
const PACKAGES = ['contracts', 'crypto', 'sdk'] as const;
/**
 * The Pintell workspaces that import the packages: server-kit builds the client
 * from the environment, the API verifies webhooks with it, and the worker also
 * validates feed payloads with the aggregator's own contracts.
 */
const CONSUMERS: Readonly<Record<string, readonly string[]>> = {
  'packages/server-kit/package.json': ['@ifi/sdk'],
  'apps/api/package.json': ['@ifi/sdk'],
  'apps/worker/package.json': ['@ifi/contracts', '@ifi/sdk'],
};

interface Options {
  readonly from: string;
  readonly ref: string;
}

function parseArgs(argv: readonly string[]): Options {
  let from = join(ROOT, '..', 'ifi-aggregator');
  let ref = 'HEAD';
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if ((flag === '--from' || flag === '--ref') && value !== undefined) {
      if (flag === '--from') {
        from = resolve(value);
      } else {
        ref = value;
      }
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${flag ?? ''} (expected --from <dir> or --ref <commit>)`);
    }
  }
  return { from, ref };
}

/** Runs a command and returns its stdout; any failure stops the script with the command's output. */
function run(command: string, args: readonly string[], cwd: string): string {
  const result = spawnSync(command, [...args], { cwd, encoding: 'utf8', shell: false });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} failed in ${cwd}:\n${result.stderr}${result.stdout}`,
    );
  }
  return result.stdout.trim();
}

interface Manifest {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  overrides?: Record<string, string>;
}

function readManifest(path: string): Manifest {
  // The shape is checked where it matters (name and version below); this is a
  // build script reading files it just wrote or that the repository owns.
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
}

function writeManifest(path: string, manifest: Manifest): void {
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`);
}

function sorted(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}

/** Exports, installs, builds and packs the three packages; returns name → tarball path. */
function pack(options: Options, sha: string): Map<string, string> {
  // A short base directory: Windows refuses the deep symlink paths of the isolated
  // linker under long temporary folders. The real path, because Windows hands out
  // an 8.3 alias (CREATO~1) that Bun cannot relate to the long one it resolves.
  const work = realpathSync.native(mkdtempSync(join(tmpdir(), 'ifi-')));
  try {
    // A clone of the committed history only: uncommitted edits and stale builds in
    // the aggregator's working tree never reach the tarballs.
    const source = join(work, 'src');
    // Byte-exact files (no CRLF conversion on Windows), so the lockfile check holds.
    const clone = ['clone', '--quiet', '--no-checkout', '--config', 'core.autocrlf=false'];
    run('git', [...clone, options.from, source], ROOT);
    run('git', ['-C', source, 'checkout', '--quiet', '--detach', sha], ROOT);
    // Bun 1.4 refuses `--frozen-lockfile` together with `--filter` in a git
    // checkout, so the frozen guarantee is checked by hand: the install must
    // leave the aggregator's lockfile byte for byte as committed.
    const lockfile = join(source, 'bun.lock');
    const committed = readFileSync(lockfile, 'utf8');
    run('bun', ['install', '--filter', '@ifi/sdk'], source);
    if (readFileSync(lockfile, 'utf8') !== committed) {
      throw new Error(`The aggregator's bun.lock at ${sha} is not in sync with its manifests`);
    }
    const out = join(work, 'out');
    const tarballs = new Map<string, string>();
    for (const name of PACKAGES) {
      const dir = join(source, 'packages', name);
      run('bun', ['run', 'build'], dir);
      run('bun', ['pm', 'pack', '--destination', out], dir);
      const manifest = readManifest(join(dir, 'package.json'));
      if (manifest.name !== `@ifi/${name}`) {
        throw new Error(`packages/${name} is ${manifest.name}, expected @ifi/${name}`);
      }
      const packed = join(out, `ifi-${name}-${manifest.version}.tgz`);
      const target = `ifi-${name}-${manifest.version}-${sha}.tgz`;
      tarballs.set(manifest.name, target);
      copyFileSync(packed, join(work, target));
    }
    for (const file of readdirSync(VENDOR).filter((entry) => entry.endsWith('.tgz'))) {
      rmSync(join(VENDOR, file));
    }
    for (const target of tarballs.values()) {
      copyFileSync(join(work, target), join(VENDOR, target));
    }
    return tarballs;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function pin(tarballs: ReadonlyMap<string, string>): void {
  const rootPath = join(ROOT, 'package.json');
  const root = readManifest(rootPath);
  const overrides: Record<string, string> = { ...root.overrides };
  for (const [name, file] of tarballs) {
    overrides[name] = `file:vendor/ifi/${file}`;
  }
  writeManifest(rootPath, { ...root, overrides: sorted(overrides) });
  for (const [consumer, names] of Object.entries(CONSUMERS)) {
    const path = join(ROOT, consumer);
    const manifest = readManifest(path);
    const dependencies = { ...manifest.dependencies };
    for (const name of names) {
      const file = tarballs.get(name);
      if (file === undefined) {
        throw new Error(`${name} was not packed`);
      }
      dependencies[name] = `file:../../vendor/ifi/${file}`;
    }
    writeManifest(path, { ...manifest, dependencies: sorted(dependencies) });
  }
}

const options = parseArgs(process.argv.slice(2));
const sha = run(
  'git',
  ['-C', options.from, 'rev-parse', '--short=7', `${options.ref}^{commit}`],
  ROOT,
);
const tarballs = pack(options, sha);
pin(tarballs);
process.stdout.write(
  [
    `Vendored @ifi packages from ${options.from} at ${sha}:`,
    ...[...tarballs.values()].map((file) => `  vendor/ifi/${file}`),
    'Next: bun install, run the checks, and commit vendor/ifi together with',
    `package.json, ${Object.keys(CONSUMERS).join(', ')} and bun.lock.`,
    '',
  ].join('\n'),
);
