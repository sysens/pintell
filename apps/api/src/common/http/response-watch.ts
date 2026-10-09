/** The part of Node's `ServerResponse` (`reply.raw`) watched here. */
export interface ClosableResponse {
  readonly writableEnded: boolean;
  once(event: 'close', listener: () => void): void;
  off(event: 'close', listener: () => void): void;
}

export interface ResponseWatch {
  /** Aborts once the response is over while the handler is still computing it. */
  readonly signal: AbortSignal;
  /** Stops watching; call it when the handler is done (its own answer then closes the response). */
  release(): void;
}

/**
 * For a handler whose work costs money (a model call): once the response is over
 * before the handler has answered, the result can no longer be delivered, so the
 * work should stop. That happens when the client goes away, and when Fastify
 * answers on the handler's behalf (its handler timeout sends a 503 first), which
 * is why "the response already ended" is a reason to abort, not to ignore.
 *
 * Not Fastify's `request.signal`: it follows the request stream's `close`, which
 * Node emits as soon as a request body has been read, so on a POST it aborts
 * before the handler starts.
 */
export function watchResponse(response: ClosableResponse): ResponseWatch {
  const controller = new AbortController();
  const onClose = (): void => {
    controller.abort(
      new Error(
        response.writableEnded
          ? 'response sent before the handler finished'
          : 'client disconnected',
      ),
    );
  };
  response.once('close', onClose);
  return {
    signal: controller.signal,
    release: () => {
      response.off('close', onClose);
    },
  };
}
