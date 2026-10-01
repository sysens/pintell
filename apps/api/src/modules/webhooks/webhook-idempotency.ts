import { ensureError } from '@pintell/contracts';

import type { LogSink } from '../../common/logging/log-sink.js';
import type { KeyValueStore } from '../../infrastructure/redis/key-value-store.js';

/** Svix retries a failed delivery for about a day and a half; three days covers it. */
const DONE_TTL_MS = 3 * 24 * 60 * 60 * 1000;
/** A claim held by a crashed process frees itself after this. */
const PROCESSING_TTL_MS = 60_000;
export const WEBHOOK_KEY_PREFIX = 'pintell:webhook:clerk:';

export type ClaimOutcome = 'claimed' | 'duplicate' | 'in-progress' | 'unavailable';

/**
 * Remembers processed Svix message ids, so a redelivered event is acknowledged
 * without running its handler again. The handlers are idempotent on their own;
 * this saves the Clerk reads and Permify writes of a replay, and keeps two replicas
 * from handling the same delivery at once.
 */
export class WebhookIdempotency {
  constructor(
    private readonly store: KeyValueStore,
    private readonly logger: LogSink,
  ) {}

  async claim(messageId: string): Promise<ClaimOutcome> {
    const key = `${WEBHOOK_KEY_PREFIX}${messageId}`;
    try {
      if (await this.store.setIfAbsent(key, 'processing', PROCESSING_TTL_MS)) {
        return 'claimed';
      }
      return (await this.store.get(key)) === 'done' ? 'duplicate' : 'in-progress';
    } catch (error) {
      // Without Redis the event is still processed: every handler is idempotent.
      this.logger.warn({ err: ensureError(error), messageId }, 'webhook idempotency unavailable');
      return 'unavailable';
    }
  }

  async complete(messageId: string): Promise<void> {
    await this.bestEffort(messageId, () =>
      this.store.set(`${WEBHOOK_KEY_PREFIX}${messageId}`, 'done', DONE_TTL_MS),
    );
  }

  /** Frees the claim after a failure so Svix's redelivery is processed. */
  async abandon(messageId: string): Promise<void> {
    await this.bestEffort(messageId, () => this.store.delete(`${WEBHOOK_KEY_PREFIX}${messageId}`));
  }

  private async bestEffort(messageId: string, command: () => Promise<void>): Promise<void> {
    try {
      await command();
    } catch (error) {
      // The claim expires on its own; the worst case is one redundant reprocessing.
      this.logger.warn({ err: ensureError(error), messageId }, 'webhook idempotency update failed');
    }
  }
}
