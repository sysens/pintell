import type { JsonValue } from '@pintell/contracts';

/** One request as the stubbed fetch received it. */
export interface RecordedRequest {
  url: string;
  method: string;
  headers: Headers;
  body: string | null;
}

export type Responder = (request: RecordedRequest) => Response | Promise<Response>;

/** A fetch stub that records every call and answers with `responder`. */
export function recordingFetch(responder: Responder): {
  fetch: typeof fetch;
  requests: RecordedRequest[];
} {
  const requests: RecordedRequest[] = [];
  const stub: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === 'string' ? init.body : null;
    const request: RecordedRequest = {
      url,
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body,
    };
    requests.push(request);
    if (init?.signal?.aborted === true) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    return responder(request);
  };
  return { fetch: stub, requests };
}

export function jsonResponse(body: JsonValue, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), { ...init, headers });
}

/** A byte stream delivering `chunks` one read at a time (strings are UTF-8 encoded). */
export function chunkedStream(chunks: readonly (string | Uint8Array)[]): {
  stream: ReadableStream<Uint8Array>;
  cancelled: () => boolean;
} {
  const encoder = new TextEncoder();
  let index = 0;
  let wasCancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[index];
      index += 1;
      if (chunk === undefined) {
        controller.close();
        return;
      }
      controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk);
    },
    cancel() {
      wasCancelled = true;
    },
  });
  return { stream, cancelled: () => wasCancelled };
}

export function sseResponse(chunks: readonly (string | Uint8Array)[]): Response {
  return new Response(chunkedStream(chunks).stream, {
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-request-id': 'req-sse' },
  });
}
