import { fetch, FormData, Headers, Request, Response } from 'undici';

/**
 * Gives the process one HTTP stack: undici's own `fetch` and its classes.
 *
 * Importing `undici` (the sources and documents packages do) installs its
 * dispatcher as the global one, and Node's built-in `fetch` cannot drive a
 * newer undici's dispatcher: every response loses its headers, so nothing is
 * decompressed and no SDK on the global `fetch` (Clerk first) can read a JSON
 * answer. With undici's `fetch` as the global one, fetch and dispatcher match.
 *
 * Call it before any module keeps a reference to `fetch`: first thing in a
 * server process.
 */
export function installUndiciFetch(): void {
  Object.assign(globalThis, { fetch, FormData, Headers, Request, Response });
}
