import { type ArgumentsHost, Catch, type ExceptionFilter } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import { captureException } from '@sentry/nestjs';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { InjectPinoLogger } from 'nestjs-pino';

import type { LogSink } from '../logging/log-sink.js';
import { toErrorResponse } from './error-response.js';

/**
 * The single place an error becomes an HTTP response: every route, guard, pipe,
 * body parser and the not-found handler end here, so every failure carries the
 * same envelope, a request id and `Cache-Control: no-store`.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter<Error> {
  constructor(@InjectPinoLogger(ApiExceptionFilter.name) private readonly logger: LogSink) {}

  catch(exception: Error, host: ArgumentsHost): void {
    // Non-Error throwables (a rejected string) still reach this signature at runtime.
    const error = ensureError(exception);
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const requestId = request.id;
    const response = toErrorResponse(error, requestId);

    if (response.severity === 'unexpected') {
      this.logger.error({ err: error, requestId }, 'request failed unexpectedly');
      captureException(error, { tags: { requestId } });
    } else if (response.severity === 'degraded') {
      this.logger.warn(
        { err: error.cause instanceof Error ? error.cause : error, requestId },
        'request failed on a dependency',
      );
    }

    // A streamed (hijacked) response has already sent its status line; the stream
    // helper reports failures in-band, so only the log above is left to do.
    if (reply.sent || reply.raw.headersSent) {
      return;
    }
    const retryAfter = response.body.error.retryAfterSeconds;
    if (retryAfter !== undefined) {
      void reply.header('retry-after', String(retryAfter));
    }
    void reply
      .status(response.status)
      .header('cache-control', 'no-store')
      .header('content-type', 'application/json; charset=utf-8')
      .send(response.body);
  }
}
