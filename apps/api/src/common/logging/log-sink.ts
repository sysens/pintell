/**
 * The slice of a pino logger that services use. Providers receive nestjs-pino's
 * `PinoLogger` (which binds the request id of the current request); tests pass a
 * plain object. Personal data is masked before it reaches a log call
 * (`maskEmail`, `maskPhone` from @pintell/server-kit).
 */
export interface LogSink {
  error(details: object, message: string): void;
  warn(details: object, message: string): void;
  info(details: object, message: string): void;
  debug(details: object, message: string): void;
}

/** Discards everything; for tests that do not assert on logs. */
export const silentLog: LogSink = {
  error: () => undefined,
  warn: () => undefined,
  info: () => undefined,
  debug: () => undefined,
};
