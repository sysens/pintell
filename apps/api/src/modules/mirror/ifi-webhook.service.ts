import type { IncomingHttpHeaders } from 'node:http';

import { Inject, Injectable } from '@nestjs/common';
import { ensureError } from '@pintell/contracts';
import { IfiIntegrityError, type IfiClient, type WebhookEvent } from '@ifi/sdk';
import { InjectPinoLogger } from 'nestjs-pino';

import { AppError, notFound, serviceUnavailable } from '../../common/errors/app-error.js';
import type { LogSink } from '../../common/logging/log-sink.js';
import type { ApiConfig } from '../../config/api-config.js';
import { InjectConfig } from '../../config/config.module.js';
import { JobsService } from '../../infrastructure/queue/jobs.service.js';
import type { KeyValueStore } from '../../infrastructure/redis/key-value-store.js';
import { MirrorStatusRepository } from './mirror-status.repository.js';

export const IFI_CLIENT = Symbol('IFI_CLIENT');
export const IFI_EVENTS = Symbol('IFI_EVENTS');

/** Deliveries are at-least-once and retried for 24 h (aggregator DESIGN §5.3). */
const EVENT_TTL_MS = 24 * 60 * 60 * 1000;
export const IFI_EVENT_PREFIX = 'pintell:webhook:ifi:';
/**
 * A burst of deliveries becomes one pull: the job waits this long, and an
 * identical pull already waiting absorbs the rest (`mirror-pull` deduplication).
 */
const DEBOUNCE_MS = 2000;

/**
 * `POST /v1/webhooks/feed` (docs/MIRROR.md): verify the sealed delivery with the
 * SDK (signed by the aggregator, sealed to Pintell's key, a webhook and not a
 * replayed response, at most five minutes old), drop an event already seen,
 * queue one debounced pull, and answer at once. The pull reads the feed; the
 * event itself carries no data.
 */
@Injectable()
export class IfiWebhookService {
  constructor(
    @Inject(IFI_CLIENT) private readonly client: Pick<IfiClient, 'webhooks'> | null,
    @Inject(IFI_EVENTS) private readonly events: KeyValueStore,
    @Inject(JobsService) private readonly jobs: Pick<JobsService, 'enqueue'>,
    @Inject(MirrorStatusRepository)
    private readonly status: Pick<MirrorStatusRepository, 'announce'>,
    @InjectConfig() private readonly config: ApiConfig,
    @InjectPinoLogger(IfiWebhookService.name) private readonly logger: LogSink,
  ) {}

  async receive(rawBody: Buffer | undefined, headers: IncomingHttpHeaders): Promise<void> {
    // With the mirror off the route does not exist, as far as a caller can tell.
    if (this.config.mirror.mode === 'off' || this.client === null) {
      throw notFound();
    }
    const event = await this.verify(this.client, rawBody, headers);
    const key = `${IFI_EVENT_PREFIX}${event.eventId}`;
    let fresh = true;
    try {
      fresh = await this.events.setIfAbsent(key, event.latestSeq, EVENT_TTL_MS);
    } catch (caught) {
      // Without Redis the pull is still queued (and the queue deduplicates it).
      this.logger.warn(
        { err: ensureError(caught), eventId: event.eventId },
        'webhook dedupe unavailable',
      );
    }
    if (!fresh) {
      this.logger.debug({ eventId: event.eventId }, 'ifi webhook already received');
      return;
    }
    try {
      await this.jobs.enqueue(
        'mirror',
        'mirror-pull',
        { trigger: 'webhook' },
        { delayMs: DEBOUNCE_MS },
      );
    } catch (caught) {
      // Forget the event so the aggregator's redelivery is acted on.
      await this.events.delete(key).catch(() => undefined);
      throw caught;
    }
    try {
      await this.status.announce(event.latestSeq, new Date());
    } catch (caught) {
      // Only the console's lag figure reads it; the pull is queued either way.
      this.logger.warn({ err: ensureError(caught) }, 'announced sequence not recorded');
    }
    this.logger.info(
      { eventId: event.eventId, latestSeq: event.latestSeq },
      'ifi changes announced',
    );
  }

  /** 401 for anything that is not a fresh delivery sealed for Pintell; 503 if the check itself failed. */
  private async verify(
    client: Pick<IfiClient, 'webhooks'>,
    rawBody: Buffer | undefined,
    headers: IncomingHttpHeaders,
  ): Promise<WebhookEvent> {
    if (rawBody === undefined) {
      throw new AppError('webhook_invalid', 401);
    }
    try {
      return await client.webhooks.verify(new Uint8Array(rawBody), headers);
    } catch (caught) {
      const error = ensureError(caught);
      if (error instanceof IfiIntegrityError) {
        throw new AppError('webhook_invalid', 401, undefined, { cause: error });
      }
      // The service keys could not be read: not the sender's fault, so it retries.
      throw serviceUnavailable(error);
    }
  }
}
