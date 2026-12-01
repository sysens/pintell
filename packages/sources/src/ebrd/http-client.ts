import { ProxyAgent } from 'undici';
import { ensureError } from '@pintell/contracts';
import { UpstreamHttpError, UpstreamParseError, UpstreamTransportError } from '../errors.js';
import type { HttpDownload, TransportOptions } from '../http/http-types.js';
import { type ProxyConfig, loadProxies } from '../proxy/proxy-config.js';
import { type ProxyEndpoint, ProxyError, exitKey } from '../proxy/proxy-endpoint.js';
import { ProxyPool } from '../proxy/proxy-pool.js';
import type { EbrdConfig } from './config.js';
import type { EbrdDetail } from './detail-parser.js';
import type { EbrdRow } from './listing-parser.js';
import { EbrdHttpSession } from './http-session.js';
import { eceppLocation } from './opportunity-page.js';
import type {
  EbrdOpportunity,
  EbrdOpportunityOptions,
  EbrdOpportunityOutline,
  EbrdSessionEvent,
} from './opportunity-types.js';
import { EceppPageError } from './page-diagnosis.js';
import {
  type EceppAccessedExercise,
  type EceppSection,
  accessNoticeExercise,
  readAccessedExercises,
  readExerciseSections,
} from './exercise-pages.js';
import {
  type EceppExerciseSteps,
  inspectExercise,
  inspectOpportunity,
  listResponseExercises,
} from './response-inspection.js';
import { withEbrdProxyRotation } from './proxy-retry.js';

export interface EbrdHttpClientOptions extends EbrdOpportunityOptions {
  /** The proxy pool every request leaves through; absent connects directly. */
  readonly proxy?: ProxyConfig;
  readonly transport?: TransportOptions;
  /** `exit` is the blocked proxy as the pool tells its exits apart (`exitKey`). */
  readonly onRotate?: (exit: string, attempt: number, reason: string) => void;
}

/**
 * Proxies one file may be tried through. A transfer that fails is seldom the
 * proxy's fault (ECEPP serves files slowly) and every further proxy starts the
 * file from its first byte: the pool's ten attempts were ten downloads of one
 * archive.
 */
const FILE_PROXY_ATTEMPTS = 2;

/** Worker and CLI share this browser-free, sequential, authenticated HTTP adapter. */
export class EbrdHttpClient {
  private pool: Promise<ProxyPool> | undefined;
  private readonly connections = new Map<
    string,
    { session: EbrdHttpSession; agent: ProxyAgent | undefined }
  >();
  private pending: Promise<void> = Promise.resolve();
  private closed = false;

  constructor(
    private readonly config: EbrdConfig,
    private readonly options: EbrdHttpClientOptions = {},
  ) {
    if (process.versions.bun !== undefined)
      throw new ProxyError('Use the worker Node.js runtime for native HTTP transport');
  }

  noticeUrl(id: string): string {
    return this.config.noticeUrlTemplate.replace('{id}', encodeURIComponent(id));
  }
  fetchListing(signal?: AbortSignal): Promise<EbrdRow[]> {
    return this.run((session) => session.fetchListing(signal), signal);
  }
  fetchDetail(id: string, signal?: AbortSignal): Promise<EbrdDetail> {
    return this.run((session) => session.fetchDetail(id, signal), signal);
  }
  open(id: string, signal?: AbortSignal): Promise<EbrdOpportunity> {
    return this.run((session) => session.open(id, signal), signal);
  }
  inspect(id: string, signal?: AbortSignal): Promise<EbrdOpportunityOutline> {
    const url = this.noticeUrl(id);
    return this.run((session) => inspectOpportunity(session, url, id, signal), signal);
  }
  /** The exercises already on the account's Response Manager (`EbrdExerciseReader`). */
  accessedExercises(signal?: AbortSignal): Promise<EceppAccessedExercise[]> {
    const origin = new URL(this.config.listUrl).origin;
    return this.run((session) => readAccessedExercises(session, origin, signal), signal);
  }
  accessExercise(
    displayId: string,
    eceppId: string,
    signal?: AbortSignal,
  ): Promise<EceppAccessedExercise | null> {
    const url = this.noticeUrl(displayId);
    return this.run((session) => accessNoticeExercise(session, url, eceppId, signal), signal);
  }
  exerciseSections(exerciseId: string, signal?: AbortSignal): Promise<EceppSection[]> {
    const origin = new URL(this.config.listUrl).origin;
    return this.run((session) => readExerciseSections(session, origin, exerciseId, signal), signal);
  }
  /** `archive` raises the size and time ceilings for an archive to open on the host. */
  downloadFile(url: string, signal?: AbortSignal, archive = false): Promise<HttpDownload> {
    return this.run(
      (session) => session.download(url, signal, archive),
      signal,
      FILE_PROXY_ATTEMPTS,
    );
  }
  /**
   * The steps of exercises the account already accessed: those named by id, else
   * every one on its Response Manager. No new interest is registered.
   */
  async inspectResponses(
    exerciseIds: readonly string[],
    signal?: AbortSignal,
  ): Promise<EceppExerciseSteps[]> {
    const origin = new URL(this.config.listUrl).origin;
    const exercises =
      exerciseIds.length === 0
        ? await this.run((session) => listResponseExercises(session, origin, signal), signal)
        : exerciseIds.map((exerciseId) => ({ exerciseId, name: '' }));
    const inspected: EceppExerciseSteps[] = [];
    // One attempt per exercise, so a failed connection retries that exercise alone.
    for (const exercise of exercises) {
      try {
        inspected.push(
          await this.run((session) => inspectExercise(session, origin, exercise, signal), signal),
        );
      } catch (caught) {
        signal?.throwIfAborted();
        const error = ensureError(caught);
        inspected.push({ ...exercise, steps: [{ url: origin, error: error.message }] });
      }
    }
    return inspected;
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.pending;
    await Promise.all(
      [...this.connections.values()].map(async (connection) => {
        if (connection.agent !== undefined) await connection.agent.close();
      }),
    );
    this.connections.clear();
  }

  /** `proxyAttempts` lowers the pool's own attempt limit for this operation. */
  private run<T>(
    operation: (session: EbrdHttpSession) => Promise<T>,
    signal?: AbortSignal,
    proxyAttempts = Number.POSITIVE_INFINITY,
  ): Promise<T> {
    const result = this.pending.then(() => this.execute(operation, signal, proxyAttempts));
    this.pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async execute<T>(
    operation: (session: EbrdHttpSession) => Promise<T>,
    signal: AbortSignal | undefined,
    proxyAttempts: number,
  ): Promise<T> {
    if (this.closed) throw new Error('ECEPP HTTP session is closed');
    signal?.throwIfAborted();
    const config = this.options.proxy;
    if (config === undefined) return await this.safe(operation, undefined);
    this.pool ??= loadProxies(config, signal)
      .then((proxies) => new ProxyPool(proxies, config.cooldownMs))
      .catch((error) => {
        this.pool = undefined;
        throw error;
      });
    return await withEbrdProxyRotation(
      await this.pool,
      (proxy) => this.safe(operation, proxy),
      {
        maxAttempts: Math.min(config.maxAttempts, proxyAttempts),
        retryDelayMs: config.retryDelayMs,
        onRotate: (proxy, attempt, reason) =>
          this.options.onRotate?.(exitKey(proxy), attempt, reason),
      },
      signal,
    );
  }

  private async safe<T>(
    operation: (session: EbrdHttpSession) => Promise<T>,
    proxy: ProxyEndpoint | undefined,
  ): Promise<T> {
    try {
      return await operation(this.sessionFor(proxy));
    } catch (caught) {
      const error = ensureError(caught);
      if (isSessionFailure(error)) await this.discard(proxy, error);
      // Login/service/CSRF URLs and underlying form diagnostics must not enter logs.
      if (error instanceof UpstreamHttpError)
        throw new UpstreamHttpError(
          'ebrd',
          eceppLocation(error.url ?? this.config.listUrl),
          error.status,
        );
      if (error instanceof UpstreamTransportError)
        throw new UpstreamTransportError(
          'ebrd',
          eceppLocation(error.url ?? this.config.listUrl),
          error.reason,
        );
      throw error;
    }
  }

  /**
   * Closes and forgets a session the portal no longer honours, so the next
   * request through this connection signs in afresh instead of reusing it.
   */
  private async discard(proxy: ProxyEndpoint | undefined, error: Error): Promise<void> {
    const key = connectionKey(proxy);
    const held = this.connections.get(key);
    if (held === undefined) return;
    this.connections.delete(key);
    if (held.agent !== undefined) await held.agent.close();
    if (error instanceof EceppPageError)
      this.options.onSession?.({
        kind: 'dropped',
        request: sessionRequest(error.context),
        page: error.page,
      });
  }

  private sessionFor(proxy: ProxyEndpoint | undefined): EbrdHttpSession {
    if (this.closed) throw new Error('ECEPP HTTP session is closed');
    const key = connectionKey(proxy);
    const held = this.connections.get(key);
    if (held !== undefined) return held.session;
    const agent =
      proxy === undefined
        ? undefined
        : new ProxyAgent({
            uri: `http://${proxy.host}:${proxy.port}`,
            token: `Basic ${Buffer.from(`${proxy.username}:${proxy.password}`).toString('base64')}`,
          });
    const session = new EbrdHttpSession(this.config, this.options, {
      ...this.options.transport,
      ...(agent === undefined ? {} : { dispatcher: agent }),
    });
    this.connections.set(key, { session, agent });
    return session;
  }
}

function connectionKey(proxy: ProxyEndpoint | undefined): string {
  return proxy === undefined ? 'direct' : `${proxy.host}:${proxy.port}`;
}

/** A failure of the session itself (sign-in, navigation, an unexpected page), not of the content. */
/**
 * A failure the session may not outlive. A timed-out or dropped connection
 * counts too: a session opened before the network went away (a laptop asleep
 * overnight) otherwise times out on every later read through its proxy, until
 * each proxy in turn is cooling down and nothing can be read at all.
 */
function isSessionFailure(error: Error): boolean {
  return (
    error instanceof EceppPageError ||
    error instanceof UpstreamTransportError ||
    (error instanceof UpstreamParseError &&
      ['login', 'navigation', 'download'].includes(error.context))
  );
}

const SESSION_REQUESTS = ['listing', 'notice', 'download', 'responses', 'exercise'] as const;

function sessionRequest(context: string): EbrdSessionEvent['request'] {
  return SESSION_REQUESTS.find((request) => request === context) ?? 'login';
}
