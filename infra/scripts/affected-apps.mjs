#!/usr/bin/env node
// Which of the four images a change between two commits can alter:
//   node infra/scripts/affected-apps.mjs <base-sha> <head-sha>
// prints {"api":true,"worker":false,"web":true,"console":false} on stdout and the reason
// for each app on stderr. CI rebuilds an affected image and re-tags the base commit's image
// for the others, so an unchanged app costs no build and its container is not restarted.
//
// An image is built from its app and the workspaces it depends on (`turbo prune`), so an
// app is affected when a file of its own or of any workspace it reaches changed. A file
// outside the workspaces counts for every image unless it is known to reach none (docs,
// workflows, infra scripts, compose files), and any doubt answers "all": a needless build
// costs minutes, a missed one ships stale code.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const APPS = ['api', 'worker', 'web', 'console'];
const COMMIT = /^[0-9a-f]{40}$/;

/** Outside the workspaces and read by no image build. */
const IGNORED_OUTSIDE = [
  /^\.github\//,
  /^docs\//,
  /^infra\//,
  /^evaluation\//,
  /^scripts\//,
  /^docker-compose\.[\w.-]+\.yml$/,
  /^\.(?:editorconfig|gitignore|prettierignore|prettierrc\.json)$/,
  /^\.env\.example$/,
];
/** Inside a workspace yet left out of its build output: tests, fixtures, tool configs, notes. */
const IGNORED_INSIDE = [
  /\.(?:int\.)?test\.tsx?$/,
  /\/__fixtures__\//,
  /\/(?:vitest|eslint)[\w.-]*\.config\.[cm]?[jt]s$/,
];
const NOTES = /\.md$/i;

function all(reason) {
  return Object.fromEntries(APPS.map((app) => [app, reason]));
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/** Workspace directory → the workspace directories it depends on directly. */
function workspaceGraph() {
  const byName = new Map();
  const manifests = [];
  for (const root of ['apps', 'packages']) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      const path = join(root, entry.name, 'package.json');
      if (!entry.isDirectory() || !existsSync(path)) continue;
      const manifest = JSON.parse(readFileSync(path, 'utf8'));
      const dir = `${root}/${entry.name}`;
      byName.set(manifest.name, dir);
      manifests.push([dir, manifest]);
    }
  }
  const graph = new Map();
  for (const [dir, manifest] of manifests) {
    const declared = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.peerDependencies,
    };
    graph.set(
      dir,
      Object.keys(declared)
        .filter((name) => byName.has(name))
        .map((name) => byName.get(name)),
    );
  }
  return graph;
}

/** The workspace directories `start` reaches, itself included. */
function reach(graph, start) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    for (const next of graph.get(queue.shift()) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

function affected(base, head) {
  if (!COMMIT.test(base) || !COMMIT.test(head)) return all('no base commit to compare with');
  try {
    git('merge-base', '--is-ancestor', base, head);
  } catch {
    return all(`base ${base.slice(0, 12)} is not an ancestor of ${head.slice(0, 12)}`);
  }
  const changed = git('diff', '--name-only', base, head).split('\n').filter(Boolean);
  const touched = new Set();
  for (const file of changed) {
    const workspace = /^(apps|packages)\/[^/]+/.exec(file)?.[0];
    if (workspace === undefined) {
      if (NOTES.test(file) || IGNORED_OUTSIDE.some((pattern) => pattern.test(file))) continue;
      return all(`${file} is read by every image build`);
    }
    if (NOTES.test(file) || IGNORED_INSIDE.some((pattern) => pattern.test(file))) continue;
    touched.add(workspace);
  }
  const graph = workspaceGraph();
  return Object.fromEntries(
    APPS.map((app) => {
      const hit = [...reach(graph, `apps/${app}`)].filter((dir) => touched.has(dir));
      return [app, hit.length > 0 ? `changed: ${hit.join(', ')}` : null];
    }),
  );
}

const [base = '', head = ''] = process.argv.slice(2);
const reasons = affected(base, head);
for (const app of APPS) {
  process.stderr.write(`${app}: ${reasons[app] ?? 'unchanged, the base image is reused'}\n`);
}
process.stdout.write(
  `${JSON.stringify(Object.fromEntries(APPS.map((app) => [app, reasons[app] !== null])))}\n`,
);
