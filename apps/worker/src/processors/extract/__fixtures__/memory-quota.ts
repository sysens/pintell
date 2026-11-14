import { type QuotaReservation, UploadQuota } from '../upload-quota.js';

/** A budget of `remaining` tokens; records what was settled and released. */
export class MemoryQuota extends UploadQuota {
  readonly settled: { reserved: number; spent: number }[] = [];
  readonly released: number[] = [];

  constructor(private remaining: number) {
    super();
  }

  reserve(organizationId: string, tokens: number): Promise<QuotaReservation | null> {
    if (tokens > this.remaining) {
      return Promise.resolve(null);
    }
    this.remaining -= tokens;
    return Promise.resolve({ organizationId, period: '2026-09', tokens });
  }

  settle(reservation: QuotaReservation, input: number, output: number): Promise<void> {
    this.settled.push({ reserved: reservation.tokens, spent: input + output });
    return Promise.resolve();
  }

  release(reservation: QuotaReservation): Promise<void> {
    this.released.push(reservation.tokens);
    return Promise.resolve();
  }
}
