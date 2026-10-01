// One HTTP stack before anything else loads (see fetch-runtime.ts).
import './fetch-runtime.js';

// Sentry next: its module initialises the SDK while the rest of the app is
// still being evaluated (see instrument.ts).
import { sentry } from './instrument.js';

import 'reflect-metadata';

import { ensureError } from '@pintell/contracts';
import { createLogger, type Logger, withTimeout } from '@pintell/server-kit';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import * as Sentry from '@sentry/nestjs';
import { Logger as PinoNestLogger } from 'nestjs-pino';

import { WorkerModule } from './app.module.js';
import { loadWorkerEnv, type WorkerEnv, workerSettings } from './config/env.js';
import { WorkerLifecycle } from './runtime/lifecycle.js';

/** Connecting, verifying processors and registering schedulers; longer means Redis is unreachable. */
const BOOT_TIMEOUT_MS = 120_000;
const SENTRY_FLUSH_MS = 3000;

async function exit(code: number): Promise<never> {
  await sentry.flush(SENTRY_FLUSH_MS);
  process.exit(code);
}

/** Before the logger exists (an invalid env) the only honest channel is stderr. */
async function failBeforeLogger(error: Error): Promise<never> {
  Sentry.captureException(error);
  process.stderr.write(`worker failed to start: ${error.message}\n`);
  return exit(1);
}

function installSignalHandlers(
  app: INestApplicationContext,
  lifecycle: WorkerLifecycle,
  logger: Logger,
): void {
  const onSignal = (signal: NodeJS.Signals): void => {
    void (async () => {
      const report = await lifecycle.stop(signal);
      await app.close();
      logger.info({ signal, ...report }, 'worker stopped');
      await exit(report.failed.length === 0 ? 0 : 1);
    })();
  };
  process.once('SIGTERM', onSignal);
  process.once('SIGINT', onSignal);
}

function installCrashHandlers(logger: Logger): void {
  const crash = (error: Error, origin: string): void => {
    logger.fatal({ err: error, origin }, 'worker crashed');
    Sentry.captureException(error);
    // State after an uncaught error is unknown; exiting lets the orchestrator
    // restart a clean process and BullMQ recover the active jobs as stalled.
    void exit(1);
  };
  process.on('uncaughtException', (error) => {
    crash(error, 'uncaughtException');
  });
  process.on('unhandledRejection', (reason) => {
    crash(ensureError(reason), 'unhandledRejection');
  });
}

function readEnv(): WorkerEnv | Error {
  try {
    return loadWorkerEnv();
  } catch (caught) {
    return ensureError(caught);
  }
}

async function main(): Promise<void> {
  const env = readEnv();
  if (env instanceof Error) {
    return failBeforeLogger(env);
  }
  const settings = workerSettings(env);
  const logger = createLogger({
    service: env.SERVICE_NAME,
    level: env.LOG_LEVEL,
    pretty: env.NODE_ENV === 'development',
    release: env.RELEASE,
  });
  installCrashHandlers(logger);

  let app: INestApplicationContext;
  try {
    app = await NestFactory.createApplicationContext(WorkerModule.forRoot(env, settings, logger), {
      bufferLogs: true,
    });
  } catch (caught) {
    const error = ensureError(caught);
    logger.fatal({ err: error }, 'worker failed to start');
    Sentry.captureException(error);
    return exit(1);
  }
  app.useLogger(app.get(PinoNestLogger));
  app.flushLogs();

  const lifecycle = app.get(WorkerLifecycle);
  // Installed before start: a SIGTERM during boot still drains what started.
  installSignalHandlers(app, lifecycle, logger);
  try {
    await withTimeout(lifecycle.start(), BOOT_TIMEOUT_MS, 'worker start');
  } catch (caught) {
    const error = ensureError(caught);
    logger.fatal({ err: error }, 'worker failed to start');
    Sentry.captureException(error);
    await lifecycle.stop('boot failure');
    await app.close();
    return exit(1);
  }
}

void main();
