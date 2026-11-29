// Restart probe for the PostgreSQL driver (postgres.js): does a process that is
// querying survive the database restarting under it, and does its pool answer
// again afterwards?
//
// It issues queries the way the API and the worker do (Drizzle sends
// `sql.unsafe(text, params, { prepare: false })`, transactions go through
// `sql.begin`) in bursts that do not wait for each other, keeps a few
// transactions open on a slow statement, restarts the container several times,
// and reports uncaught exceptions, queries that never settled and the time to the
// first answer after each restart. Run it before changing the driver's major
// version or patching it.
//
// The open transactions are what matters. postgres.js 3.4.9 crashed the process
// when a restart caught one: the failed transaction sent its ROLLBACK to the
// connection that had just closed, and the flush scheduled for it threw
// `Cannot read properties of null (reading 'write')` outside any promise.
//
//   docker run -d --name pg-restart-probe -p 127.0.0.1:55439:5432 \
//     -e POSTGRES_USER=probe -e POSTGRES_PASSWORD=probe -e POSTGRES_DB=probe \
//     pgvector/pgvector:0.8.7-pg17-bookworm
//   node scripts/postgres-restart-probe.mjs [--driver <a postgres package directory>]
//     [--restarts 6] [--stop-timeout 0] [--container pg-restart-probe] [--url postgres://…]
//     [--driver-backoff]
//
// `--stop-timeout 0` kills the server (connections are reset); a value above 0
// lets it shut down first (sessions end with FATAL 57P01). Exit status 0 means the
// process survived every restart, every query settled and the pool recovered.
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs, promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const run = promisify(execFile);
const { values: args } = parseArgs({
  options: {
    driver: {
      type: 'string',
      default: join(import.meta.dirname, '../packages/db/node_modules/postgres'),
    },
    container: { type: 'string', default: 'pg-restart-probe' },
    url: { type: 'string', default: 'postgres://probe:probe@127.0.0.1:55439/probe' },
    restarts: { type: 'string', default: '6' },
    'stop-timeout': { type: 'string', default: '0' },
    'driver-backoff': { type: 'boolean', default: false },
  },
});

const WARM_UP_MS = 2000;
const BURST_EVERY_MS = 2;
const RECOVERY_LIMIT_MS = 60_000;
const BETWEEN_RESTARTS_MS = 3000;
const SETTLE_LIMIT_MS = 60_000;
/** Transactions kept open on a slow statement, as a worker's job handlers are. */
const OPEN_TRANSACTIONS = 4;
const AFTER_FAILED_TRANSACTION_MS = 50;
/** A failed query is followed at once by another, this many times: no pause, as careless retry code would. */
const FOLLOW_UPS = 3;

const { default: postgres } = await import(pathToFileURL(join(args.driver, 'src/index.js')).href);
const { default: manifest } = await import(pathToFileURL(join(args.driver, 'package.json')).href, {
  with: { type: 'json' },
});

const uncaught = [];
const unhandled = [];
process.on('uncaughtException', (error) => uncaught.push(error));
process.on('unhandledRejection', (error) => unhandled.push(error));

// The options createDatabase (packages/db/src/client.ts) passes, its reconnect
// schedule included; `--driver-backoff` leaves that to the driver, to compare.
const sql = postgres(args.url, {
  max: 10,
  prepare: true,
  idle_timeout: 20,
  connect_timeout: 10,
  ...(args['driver-backoff']
    ? {}
    : { backoff: (attempt) => (0.5 + Math.random() / 2) * Math.min(0.1 * 2 ** (attempt - 1), 1) }),
  onnotice: () => undefined,
  connection: { application_name: 'pintell-restart-probe' },
});

const counts = { issued: 0, succeeded: 0, rejected: 0 };
const rejections = new Map();
let lastSuccessAt = 0;
let serial = 0;
let running = true;

function track(promise, followUps = FOLLOW_UPS) {
  counts.issued += 1;
  promise.then(
    () => {
      counts.succeeded += 1;
      lastSuccessAt = performance.now();
    },
    (error) => {
      counts.rejected += 1;
      const code = String(error?.code ?? error?.name ?? 'unknown');
      rejections.set(code, (rejections.get(code) ?? 0) + 1);
      if (followUps > 0) {
        track(sql.unsafe('select $1::int as n', [serial], { prepare: false }), followUps - 1);
      }
    },
  );
}

function burst() {
  serial += 1;
  const n = serial;
  track(sql.unsafe('select $1::int as n', [n], { prepare: false }));
  track(sql.unsafe('insert into probe_rows (n) values ($1)', [n], { prepare: false }));
  track(
    sql.unsafe('select n from probe_rows where n = $1 limit 1', [n], { prepare: false }).values(),
  );
  track(sql`select ${n}::int as n, ${'x'.repeat(n % 2048)}::text as padding`);
  // Rare enough to leave most of the pool free: the open transactions must keep running.
  if (n % 50 === 0) {
    track(sql.unsafe('select pg_sleep(0.1)', [], { prepare: false }));
  }
  if (n % 7 === 0) {
    track(
      sql.begin(async (tx) => {
        await tx.unsafe('insert into probe_rows (n) values ($1)', [-n], { prepare: false });
        await tx.unsafe('select count(*) from probe_rows where n < $1', [0], { prepare: false });
      }),
    );
  }
}

async function transactions() {
  while (running) {
    const transaction = sql.begin(async (tx) => {
      await tx.unsafe('insert into probe_rows (n) values ($1)', [-1], { prepare: false });
      await tx.unsafe('select pg_sleep(0.15)', [], { prepare: false });
      await tx.unsafe('select count(*) from probe_rows where n < $1', [0], { prepare: false });
    });
    track(transaction, 0);
    await transaction.catch(() => sleep(AFTER_FAILED_TRANSACTION_MS));
  }
}

async function waitFor(done, limitMs) {
  const deadline = performance.now() + limitMs;
  while (!done() && performance.now() < deadline) {
    await sleep(20);
  }
  return done();
}

await sql`create table if not exists probe_rows (id bigserial primary key, n integer not null)`;
await sql`truncate probe_rows`;

const load = setInterval(burst, BURST_EVERY_MS);
const open = Array.from({ length: OPEN_TRANSACTIONS }, () => transactions());
await sleep(WARM_UP_MS);

const restarts = [];
for (let round = 1; round <= Number(args.restarts); round += 1) {
  const uncaughtBefore = uncaught.length;
  await run('docker', ['restart', '-t', args['stop-timeout'], args.container]);
  const restartedAt = performance.now();
  const recovered = await waitFor(() => lastSuccessAt > restartedAt, RECOVERY_LIMIT_MS);
  restarts.push({
    round,
    recovered,
    msToFirstAnswer: recovered ? Math.round(lastSuccessAt - restartedAt) : null,
    uncaughtExceptions: uncaught.length - uncaughtBefore,
  });
  await sleep(BETWEEN_RESTARTS_MS);
}

clearInterval(load);
running = false;
const stoppedAt = performance.now();
const settled = await waitFor(
  () => counts.succeeded + counts.rejected === counts.issued,
  SETTLE_LIMIT_MS,
);
const msToSettle = Math.round(performance.now() - stoppedAt);
const neverSettled = counts.issued - counts.succeeded - counts.rejected;
if (settled) {
  await Promise.all(open);
}
const final = await Promise.allSettled(
  Array.from({ length: 50 }, (_, n) => sql.unsafe('select $1::int as n', [n], { prepare: false })),
);
const finalFailures = final.filter((result) => result.status === 'rejected').length;
await sql.end({ timeout: 5 });

const survived = uncaught.length === 0;
const passed = survived && settled && finalFailures === 0 && restarts.every((r) => r.recovered);
const report = {
  driver: `${manifest.name}@${manifest.version}`,
  runtime: `node ${process.version}`,
  stopTimeoutSeconds: Number(args['stop-timeout']),
  reconnectSchedule: args['driver-backoff'] ? 'driver default' : 'createDatabase',
  passed,
  uncaughtExceptions: uncaught.length,
  firstUncaught: uncaught[0]?.stack?.split('\n').slice(0, 4).join(' | ') ?? null,
  unhandledRejections: unhandled.length,
  queries: { ...counts },
  neverSettled,
  msToSettle: settled ? msToSettle : null,
  rejectionsByCode: Object.fromEntries([...rejections].sort((a, b) => b[1] - a[1])),
  restarts,
  finalCheckFailures: finalFailures,
};
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(passed ? 0 : 1);
