import { Readable } from 'node:stream';

import type { StorageConfig } from '../storage/config.js';
import { ObjectStore } from '../storage/object-store.js';

export const TEST_STORAGE: StorageConfig = {
  endpoint: 'http://localhost:9000',
  region: 'auto',
  bucket: 'pintell-documents',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  forcePathStyle: true,
};

/** The part of an outgoing SDK request the tests look at. */
export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string | readonly string[] | null>>;
  readonly headers: Readonly<Record<string, string>>;
}

export interface ScriptedResponse {
  readonly statusCode: number;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string | Buffer;
}

/**
 * An S3 client request handler that never touches the network: it records
 * every request and answers from a script. The real serialisers, signers and
 * error parsers of the SDK still run.
 */
export function scriptedHandler(respond: (request: RecordedRequest) => ScriptedResponse): {
  readonly requests: RecordedRequest[];
  readonly handler: {
    handle(request: RecordedRequest): Promise<{ response: { statusCode: number; headers: Record<string, string>; body: Readable } }>;
    updateHttpClientConfig(): void;
    httpHandlerConfigs(): Record<string, never>;
  };
} {
  const requests: RecordedRequest[] = [];
  return {
    requests,
    handler: {
      handle(request) {
        requests.push({ method: request.method, path: request.path, query: request.query, headers: { ...request.headers } });
        const scripted = respond(request);
        const body = scripted.body === undefined ? [] : [Buffer.from(scripted.body)];
        return Promise.resolve({
          response: { statusCode: scripted.statusCode, headers: { ...scripted.headers }, body: Readable.from(body) },
        });
      },
      updateHttpClientConfig() {
        // Nothing to configure: there is no connection pool.
      },
      httpHandlerConfigs() {
        return {};
      },
    },
  };
}

export function scriptedStore(respond: (request: RecordedRequest) => ScriptedResponse): {
  readonly store: ObjectStore;
  readonly requests: RecordedRequest[];
} {
  const { handler, requests } = scriptedHandler(respond);
  return { store: ObjectStore.fromConfig(TEST_STORAGE, { requestHandler: handler }), requests };
}

export const S3_ERROR = (code: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${code}</Message></Error>`;
