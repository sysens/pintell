import { createServer, type Server } from 'node:http';
import type { LookupAddress } from 'node:dns';
import type { AddressInfo } from 'node:net';

import { request } from 'undici';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPinnedDispatcher, pinnedLookup } from './pinned-agent.js';

const TARGET = { hostname: 'documents.test', address: '203.0.113.10', family: 4 as const };

describe('pinnedLookup', () => {
  it('answers with the vetted address in the single-address form', () => {
    const lookup = pinnedLookup(TARGET);
    let answer: [string | LookupAddress[], number | undefined] | null = null;
    lookup('documents.test', {}, (error, address, family) => {
      expect(error).toBeNull();
      answer = [address, family];
    });
    expect(answer).toEqual(['203.0.113.10', 4]);
  });

  it('answers with the vetted address in the all-addresses form (happy eyeballs)', () => {
    const lookup = pinnedLookup(TARGET);
    let answer: string | LookupAddress[] | null = null;
    lookup('DOCUMENTS.test', { all: true }, (error, address) => {
      expect(error).toBeNull();
      answer = address;
    });
    expect(answer).toEqual([{ address: '203.0.113.10', family: 4 }]);
  });

  it('refuses to resolve any other host', () => {
    const lookup = pinnedLookup(TARGET);
    let failure: NodeJS.ErrnoException | null = null;
    lookup('elsewhere.test', {}, (error) => {
      failure = error;
    });
    expect(failure).toMatchObject({ code: 'ENOTFOUND' });
  });
});

describe('createPinnedDispatcher', () => {
  // A loopback server stands in for "the address that was vetted"; the name
  // `documents.test` resolves nowhere, so a response proves the socket went to
  // the pinned address without consulting DNS.
  let server: Server;
  let port = 0;
  const seenHosts: string[] = [];

  beforeAll(async () => {
    server = createServer((incoming, outgoing) => {
      seenHosts.push(incoming.headers.host ?? '');
      outgoing.writeHead(200, { 'content-type': 'text/plain' });
      outgoing.end('pinned');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const bound: AddressInfo | string | null = server.address();
    if (bound === null || typeof bound === 'string') {
      throw new Error('test server did not bind a TCP port');
    }
    port = bound.port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  });

  const limits = {
    connectTimeoutMs: 2000,
    headersTimeoutMs: 2000,
    bodyTimeoutMs: 2000,
    maxBytes: 1024,
  };

  it('connects to the pinned address while keeping the hostname on the request', async () => {
    const url = new URL(`http://documents.test:${port}/tor.txt`);
    const dispatcher = createPinnedDispatcher(
      { url, hostname: 'documents.test', address: '127.0.0.1', family: 4 },
      limits,
    );
    try {
      const response = await request(url, { dispatcher });
      expect(response.statusCode).toBe(200);
      expect(await response.body.text()).toBe('pinned');
      expect(seenHosts.at(-1)).toBe(`documents.test:${port}`);
    } finally {
      await dispatcher.destroy();
    }
  });

  it('cannot be used to reach a different host', async () => {
    const url = new URL(`http://documents.test:${port}/`);
    const dispatcher = createPinnedDispatcher(
      { url, hostname: 'documents.test', address: '127.0.0.1', family: 4 },
      limits,
    );
    try {
      await expect(request(`http://other.test:${port}/`, { dispatcher })).rejects.toThrow();
    } finally {
      await dispatcher.destroy();
    }
  });
});
