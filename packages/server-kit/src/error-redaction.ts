/**
 * Query values out of errors before they are logged or sent to Sentry.
 *
 * drizzle-orm's `DrizzleQueryError` carries the bound values twice: in its message
 * (`Failed query: <sql>\nparams: <values>`, repeated in `stack`) and in an
 * enumerable `params` array that pino's error serializer copies. Those values are
 * what people typed: e-mails, phone numbers, chat questions, declared finances.
 * Postgres errors add `detail`, which echoes key values ("Key (email)=(…) already
 * exists", "Failing row contains (…)"), and a data exception (SQLSTATE class 22)
 * quotes the offending input in its message ("invalid input syntax for type
 * integer: "…""); postgres.js keeps `parameters` and `args` on errors when its
 * debug mode is on. The SQL text itself is kept: it is parameterised, and it is
 * what makes a failure diagnosable.
 */

import { isIP } from 'node:net';

export const REDACTED_PARAMS = '[redacted]';

/** `\nparams: …` to the end of the message: Drizzle puts nothing after the values. */
const PARAMS_TAIL = /\nparams: [\s\S]*$/;
const PARAMS_IN_STACK = /\nparams: [\s\S]*?(?=\n {4}at |$)/;

/** Keys holding bound values on any error of the chain. */
const VALUE_KEYS = ['params', 'parameters', 'args'] as const;
const MAX_DEPTH = 8;

/** The message without Drizzle's `params:` tail; anything else is returned as is. */
export function redactQueryParams(text: string): string {
  return text.replace(PARAMS_TAIL, `\nparams: ${REDACTED_PARAMS}`);
}

function holdsValues(error: Error): boolean {
  return (
    VALUE_KEYS.some((key) => Object.hasOwn(error, key)) ||
    (error.name === 'PostgresError' && Object.hasOwn(error, 'detail'))
  );
}

const QUOTED = /"(?:[^"\\]|\\.)*"/g;

function isDataException(error: Error): boolean {
  return (
    error.name === 'PostgresError' &&
    'code' in error &&
    typeof error.code === 'string' &&
    error.code.startsWith('22')
  );
}

function redactedMessage(error: Error): string {
  const message = redactQueryParams(error.message);
  return isDataException(error) ? message.replace(QUOTED, `"${REDACTED_PARAMS}"`) : message;
}

function redactAt(error: Error, depth: number): Error {
  const cause =
    error.cause instanceof Error && depth < MAX_DEPTH
      ? redactAt(error.cause, depth + 1)
      : error.cause;
  const message = redactedMessage(error);
  if (message === error.message && cause === error.cause && !holdsValues(error)) {
    return error;
  }
  // Same prototype, so `instanceof` and the class name pino and Sentry report hold.
  const descriptors = Object.getOwnPropertyDescriptors(error);
  for (const key of VALUE_KEYS) {
    Reflect.deleteProperty(descriptors, key);
  }
  if (error.name === 'PostgresError') {
    Reflect.deleteProperty(descriptors, 'detail');
  }
  const copy: Error = Object.create(Object.getPrototypeOf(error) as object, descriptors) as Error;
  Object.defineProperty(copy, 'message', { value: message, writable: true, configurable: true });
  if (typeof error.stack === 'string') {
    // The stack starts with `<name>: <message>`; a replacer function, because SQL
    // and values may contain `$&`-style patterns.
    const stack = error.stack.includes(error.message)
      ? error.stack.replace(error.message, () => message)
      : error.stack.replace(PARAMS_IN_STACK, `\nparams: ${REDACTED_PARAMS}`);
    Object.defineProperty(copy, 'stack', { value: stack, writable: true, configurable: true });
  }
  if (cause !== error.cause) {
    Object.defineProperty(copy, 'cause', { value: cause, writable: true, configurable: true });
  }
  return copy;
}

/**
 * The error with query values removed from it and every cause, or the error
 * itself when it holds none. A copy, so the caller's error is left untouched.
 */
export function redactError(error: Error): Error {
  return redactAt(error, 0);
}

/**
 * Each message of the error's cause chain that redaction changes, mapped to its
 * redacted form: for reports (Sentry) built from messages before they reach us.
 */
export function redactedMessages(error: Error): ReadonlyMap<string, string> {
  const messages = new Map<string, string>();
  let original: Error | undefined = error;
  let redacted: Error | undefined = redactError(error);
  for (let depth = 0; original !== undefined && redacted !== undefined; depth += 1) {
    if (depth > MAX_DEPTH) {
      break;
    }
    if (original.message !== redacted.message) {
      messages.set(original.message, redacted.message);
    }
    original = original.cause instanceof Error ? original.cause : undefined;
    redacted = redacted.cause instanceof Error ? redacted.cause : undefined;
  }
  return messages;
}

/** What stands in for the upstream feed's address in errors and reports. */
export const UPSTREAM = '[upstream]';

/**
 * How a message can spell the upstream feed's address (IFI_BASE_URL), longest
 * first: origin, host, hostname. None for an unset or non-http(s) URL.
 */
export function upstreamTerms(baseUrl: string | undefined): string[] {
  if (baseUrl === undefined || !URL.canParse(baseUrl)) {
    return [];
  }
  const url = new URL(baseUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return [];
  }
  return [...new Set([url.origin, url.host, url.hostname])];
}

/** What stands in for any other IP address. */
export const IP_ADDRESS = '[ip]';

// Candidates only; `isIP` decides. Node spells `connect ECONNREFUSED ::1:443` without brackets,
// and an address can end in `::` (`2001:db8::`), so the last character may be a colon.
const IPV6_LIKE = /(?<![\w.:])[\da-f]*:[\da-f:.]*(?![\w.:])/giu;
const IPV4_LIKE = /(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?![\w.])/gu;

function hideAddress(found: string): string {
  if (isIP(found) !== 0) {
    return IP_ADDRESS;
  }
  const port = /:\d{1,5}$/u.exec(found)?.[0] ?? '';
  return port !== '' && isIP(found.slice(0, -port.length)) !== 0 ? IP_ADDRESS + port : found;
}

/**
 * `text` with every term (see `upstreamTerms`) replaced by `[upstream]` and every
 * remaining IP address by `[ip]`: a refused or timed-out connection names the
 * address it dialled, and for a DNS-named upstream that address can change at
 * any time, so no list of known addresses can cover it.
 */
export function redactUpstream(text: string, terms: readonly string[]): string {
  return terms
    .reduce((out, term) => out.replaceAll(term, UPSTREAM), text)
    .replace(IPV6_LIKE, hideAddress)
    .replace(IPV4_LIKE, hideAddress);
}
