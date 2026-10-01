// Enforces the 300-line limit on every source file, including the file types
// ESLint does not see (CSS, SQL seeds, shell). Generated files are exempt.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const LIMIT = 300;
const CHECKED = /\.(ts|tsx|js|mjs|cjs|css|sql|sh|perm)$/;
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.next', '.turbo', 'coverage', '.git']);
const SKIPPED_PATHS = [/[\\/]migrations[\\/]/, /[\\/]__fixtures__[\\/]/, /next-env\.d\.ts$/];

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) {
        yield* walk(join(dir, entry.name));
      }
    } else if (CHECKED.test(entry.name)) {
      yield join(dir, entry.name);
    }
  }
}

const offenders: string[] = [];
for (const top of ['apps', 'packages', 'scripts', 'infra']) {
  const dir = join(ROOT, top);
  if (!existsSync(dir)) {
    continue;
  }
  for await (const file of walk(dir)) {
    if (SKIPPED_PATHS.some((pattern) => pattern.test(file))) {
      continue;
    }
    const lines = (await readFile(file, 'utf8')).split('\n').length;
    if (lines > LIMIT) {
      offenders.push(`${relative(ROOT, file)}: ${lines} lines`);
    }
  }
}

if (offenders.length > 0) {
  process.stderr.write(`Files over ${LIMIT} lines:\n${offenders.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`All source files are within ${LIMIT} lines.\n`);
