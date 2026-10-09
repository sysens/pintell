import { type DestinationStream, type LogFn, type Logger, type LoggerOptions, pino } from 'pino';

import type { LogLevel } from './env/fragments.js';
import { redactError, redactQueryParams } from './error-redaction.js';

export type { Logger } from 'pino';

export const REDACTED = '[redacted]';

/** Keys that hold credentials wherever they appear (top level or one object down). */
const SECRET_KEYS = [
  'password',
  'token',
  'apiKey',
  'accessToken',
  'refreshToken',
  'secret',
  'clientSecret',
] as const;

/** Request and response headers that carry credentials or sessions. */
const SECRET_HEADERS = ['authorization', 'cookie', '["set-cookie"]', '["x-api-key"]'] as const;

function headerPath(prefix: string, header: string): string {
  return header.startsWith('[') ? `${prefix}${header}` : `${prefix}.${header}`;
}

/**
 * Object depths redaction covers. pino's redaction has no recursive wildcard,
 * so each depth is listed; three levels covers `{ job: { upstream: { token } } }`
 * without making every log line pay for a deep scan.
 */
const DEPTH_PREFIXES = ['', '*.', '*.*.', '*.*.*.'] as const;

/**
 * Paths pino blanks before a line is written. Headers are covered as pino-http
 * logs them (`req.headers.*`, `res.headers.*`) and on nested objects, so a logged
 * `{ upstream: { response: { headers } } }` is safe too.
 */
export const REDACT_PATHS: readonly string[] = [
  ...DEPTH_PREFIXES.flatMap((prefix) => SECRET_KEYS.map((key) => `${prefix}${key}`)),
  ...DEPTH_PREFIXES.flatMap((prefix) =>
    SECRET_HEADERS.map((header) => headerPath(`${prefix}headers`, header)),
  ),
];

/** `{ err }` (pino's and nestjs-pino's key) and `{ error }` with query values removed. */
function redactErrorFields(fields: object): object {
  let redacted = fields;
  if ('err' in fields && fields.err instanceof Error) {
    const err = redactError(fields.err);
    redacted = err === fields.err ? redacted : { ...redacted, err };
  }
  if ('error' in fields && fields.error instanceof Error) {
    const error = redactError(fields.error);
    redacted = error === fields.error ? redacted : { ...redacted, error };
  }
  return redacted;
}

/**
 * Removes query values (see error-redaction.ts) from the arguments of every log
 * call. A hook rather than an `err` serializer: children inherit hooks but not a
 * serializer that a child overrides, and pino-http's request loggers bring their
 * own `err` serializer; and pino copies an error's message into `msg` before any
 * serializer runs.
 */
function redactLogArguments(this: Logger, args: Parameters<LogFn>, method: LogFn): void {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (typeof value === 'string') {
      args[index] = redactQueryParams(value);
    } else if (value instanceof Error) {
      args[index] = redactError(value);
    } else if (index === 0 && typeof value === 'object' && value !== null) {
      args[index] = redactErrorFields(value);
    }
  }
  method.apply(this, args);
}

export interface LoggerConfig {
  /** `api`, `worker`, … — added to every line. */
  readonly service: string;
  readonly level: LogLevel;
  /** Human-readable output for local development (needs `pino-pretty` in the app). */
  readonly pretty?: boolean;
  /** Build identifier, added to every line when known. */
  readonly release?: string | undefined;
  /** Where lines go; stdout when absent. Tests pass a stream to inspect output. */
  readonly destination?: DestinationStream;
}

/**
 * The structured JSON logger for Node apps: ISO timestamps, level names
 * instead of numbers, the service on every line, credentials redacted and query
 * values kept out of logged errors.
 */
export function createLogger(config: LoggerConfig): Logger {
  const options: LoggerOptions = {
    level: config.level,
    base:
      config.release === undefined
        ? { service: config.service }
        : { service: config.service, release: config.release },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
    redact: { paths: [...REDACT_PATHS], censor: REDACTED },
    hooks: { logMethod: redactLogArguments },
  };
  if (config.pretty === true) {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss.l', ignore: 'pid,hostname' },
      },
    });
  }
  return config.destination === undefined ? pino(options) : pino(options, config.destination);
}
