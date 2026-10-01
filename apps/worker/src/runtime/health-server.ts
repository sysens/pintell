import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

import type { QueueName } from '@pintell/jobs';

/** Where the process is in its life, as the liveness endpoint reports it. */
export type LivenessState = 'starting' | 'ok' | 'degraded' | 'shutting_down';

export interface LivenessBody {
  readonly status: LivenessState;
  readonly release: string;
  readonly queues: readonly QueueName[];
}

export interface LivenessResponse {
  readonly statusCode: number;
  readonly body: LivenessBody;
}

/**
 * `GET /health/live`: 200 only while the process consumes its queues with
 * Redis connected. `degraded` (a worker stopped, Redis lost) and
 * `shutting_down` answer 503, so the orchestrator restarts a stuck process and
 * stops routing health checks to a draining one.
 */
export function livenessResponse(
  state: LivenessState,
  release: string,
  queues: readonly QueueName[],
): LivenessResponse {
  return { statusCode: state === 'ok' ? 200 : 503, body: { status: state, release, queues } };
}

const LIVENESS_PATH = '/health/live';

function send(response: ServerResponse, statusCode: number, body: object): void {
  const text = JSON.stringify(body);
  response.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  });
  response.end(text);
}

/**
 * A bare node:http listener: the worker has no HTTP framework, and a health
 * probe must answer even when the event loop is busy with jobs, so it does as
 * little as possible.
 */
export class HealthServer {
  #server: Server | null = null;

  constructor(
    private readonly port: number,
    private readonly probe: () => LivenessResponse,
  ) {}

  listen(): Promise<void> {
    const server = createServer((request: IncomingMessage, response: ServerResponse) => {
      const path = (request.url ?? '').split('?')[0];
      if (request.method !== 'GET' || path !== LIVENESS_PATH) {
        send(response, 404, { status: 'not_found' });
        return;
      }
      const result = this.probe();
      send(response, result.statusCode, result.body);
    });
    // A probe that hangs is worse than one that fails: the orchestrator waits.
    server.requestTimeout = 5000;
    server.headersTimeout = 5000;
    this.#server = server;
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.port, () => {
        server.off('error', reject);
        resolve();
      });
    });
  }

  /** The bound port, which differs from the configured one only when that was 0. */
  boundPort(): number | null {
    const address = this.#server?.address() ?? null;
    return address !== null && typeof address === 'object' ? address.port : null;
  }

  close(): Promise<void> {
    const server = this.#server;
    this.#server = null;
    if (server === null) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      server.close(() => {
        resolve();
      });
      server.closeAllConnections();
    });
  }
}
