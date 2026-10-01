import { type DestinationStream, type Logger, type LoggerOptions, pino } from 'pino';

import type { LogLevel } from './env/fragments.js';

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
 * instead of numbers, the service on every line and credentials redacted.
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
