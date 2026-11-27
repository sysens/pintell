import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { UpstreamTransportError } from '../errors.js';
import { HttpClient } from './http-client.js';
import { ADB_RETRY_POLICY } from './retry-policy.js';

/**
 * A loopback server, not undici's `MockAgent`: the mock answers without the
 * connection whose silence the idle timeout measures.
 */
let server: Server;
let origin: string;
const CHUNK = 'x'.repeat(8);

beforeAll(async () => {
  server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'application/octet-stream' });
    response.write(CHUNK);
    if (request.url === '/stalls') {
      // The first bytes arrive and then nothing does: a transfer that died.
      return;
    }
    // Slow but alive: a chunk every 60 ms for about 600 ms.
    let sent = 1;
    const timer = setInterval(() => {
      response.write(CHUNK);
      sent += 1;
      if (sent === 10) {
        clearInterval(timer);
        response.end();
      }
    }, 60);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

function client(): HttpClient {
  return new HttpClient({
    upstream: 'adb',
    userAgent: 'PintellTest/1.0',
    // The whole-attempt budget is generous on purpose: silence must end the stalled transfer.
    timeoutMs: 20_000,
    retry: { ...ADB_RETRY_POLICY, attempts: 1 },
    maxResponseBytes: 1024,
  });
}

describe('idle timeout of a file transfer', () => {
  it('lets a slow transfer finish although it outlasts the idle timeout', async () => {
    const file = await client().download({
      method: 'GET',
      url: `${origin}/slow`,
      idleTimeoutMs: 300,
    });
    expect(file.bytes.byteLength).toBe(CHUNK.length * 10);
  });

  it('gives up a transfer that falls silent long before the attempt budget', async () => {
    const started = Date.now();
    const failure = await client()
      .download({ method: 'GET', url: `${origin}/stalls`, idleTimeoutMs: 300 })
      .catch((error: Error) => error);
    expect(failure).toBeInstanceOf(UpstreamTransportError);
    expect(failure).toMatchObject({ reason: 'timeout' });
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});
