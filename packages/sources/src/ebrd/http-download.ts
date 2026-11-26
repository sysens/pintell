import type { HttpClient } from '../http/http-client.js';
import type { HttpDownload, HttpResponse } from '../http/http-types.js';
import { RESPONSE_CAPS } from '../shared/config.js';
import type { EbrdSessionEvent } from './opportunity-types.js';
import { diagnosePage, EceppPageError, type EceppPageKind } from './page-diagnosis.js';

/**
 * A tender file is read whole in one request, and ECEPP serves files slowly:
 * an 82 MB archive arrived at 120 to 180 KB/s (measured 2026-11-17), eleven
 * minutes of steady transfer that a ten-minute budget cut off and started over
 * on the next proxy. So silence ends a transfer, not its length: no byte for a
 * minute is a dead connection, while a file that keeps arriving gets the time
 * its size ceiling needs at about 100 KB/s.
 */
const FILE_IDLE_TIMEOUT_MS = 60_000;
/** A document's ceiling (60 MiB) at about 70 KB/s. */
const FILE_TIMEOUT_MS = 900_000;
/** An archive's ceiling (300 MiB) at about 115 KB/s. */
const ARCHIVE_TIMEOUT_MS = 2_700_000;

/**
 * Pages that say the session is gone rather than the file: ECEPP drops a
 * session when the account signs in elsewhere and then answers a file request
 * with its signed-out or sign-in page. Any other page is the portal's answer
 * about the file itself, and signing in again (an emailed MFA token each time)
 * would not change it.
 */
const SESSION_PAGES: ReadonlySet<EceppPageKind> = new Set([
  'signed-out',
  'login-form',
  'cas',
  'mfa',
]);

/** What a download needs from its session. */
export interface EbrdDownloadContext {
  /** The session's HTTP client; `renew` replaces it. */
  http(): HttpClient;
  /** Forgets the session and signs in again. */
  renew(signal?: AbortSignal): Promise<void>;
  onSession?(event: EbrdSessionEvent): void;
}

/**
 * One file by GET in the signed-in session. A sign-in or signed-out page served
 * in its place signs in again and asks for the file once more, as a page read
 * does; any other page fails as a session failure naming what was served.
 */
export async function downloadEbrdFile(
  context: EbrdDownloadContext,
  url: string,
  archive: boolean,
  signal?: AbortSignal,
): Promise<HttpDownload> {
  const first = await requestFile(context.http(), url, archive, signal);
  const page = servedPage(first);
  if (page === null) return first;
  const stale = diagnosePage(page);
  if (!SESSION_PAGES.has(stale.kind))
    throw new EceppPageError('download', 'answered with a page, not a file', stale);
  await context.renew(signal);
  const again = await requestFile(context.http(), url, archive, signal);
  const still = servedPage(again);
  if (still !== null)
    throw new EceppPageError(
      'download',
      'answered with a page after a fresh sign-in',
      diagnosePage(still),
    );
  context.onSession?.({ kind: 'relogin', request: 'download', page: stale });
  return again;
}

function requestFile(
  http: HttpClient,
  url: string,
  archive: boolean,
  signal?: AbortSignal,
): Promise<HttpDownload> {
  return http.download({
    method: 'GET',
    url,
    headers: { accept: '*/*' },
    maxResponseBytes: archive ? RESPONSE_CAPS.archive : RESPONSE_CAPS.document,
    timeoutMs: archive ? ARCHIVE_TIMEOUT_MS : FILE_TIMEOUT_MS,
    idleTimeoutMs: FILE_IDLE_TIMEOUT_MS,
    signal,
  });
}

/** The page ECEPP served in a file's place (HTML, or nothing at all), or null for a file. */
function servedPage(file: HttpDownload): HttpResponse | null {
  if (!file.contentType.toLowerCase().startsWith('text/html') && file.bytes.byteLength > 0)
    return null;
  return {
    url: file.url,
    status: file.status,
    contentType: file.contentType,
    text: new TextDecoder().decode(file.bytes),
  };
}
