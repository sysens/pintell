import { ceilingPassed, type ExtractionSpend } from '@pintell/db';

import { type HoldRequest, SpendLedger } from '../spend-ledger.js';

/** The spend books in memory, weighed by the same rule as `holdPublicSpend`. */
export class MemorySpendLedger extends SpendLedger {
  /** Settled public spend, as the runs and the judge's calls booked it. */
  settled: ExtractionSpend = { todayUsd: 0, monthUsd: 0 };
  readonly holds = new Map<string, number>();
  /** Every amount a hold was asked to grow by, granted or not. */
  readonly asked: number[] = [];

  inFlight(): Promise<ExtractionSpend> {
    return Promise.resolve(this.#inFlight());
  }

  hold(request: HoldRequest): Promise<'daily' | 'monthly' | null> {
    this.asked.push(request.amountUsd);
    const cap = ceilingPassed(this.#inFlight(), request.amountUsd, request.ceilings);
    if (cap === null) {
      this.holds.set(request.holdId, (this.holds.get(request.holdId) ?? 0) + request.amountUsd);
    }
    return Promise.resolve(cap);
  }

  release(holdId: string): Promise<void> {
    this.holds.delete(holdId);
    return Promise.resolve();
  }

  /** What `finishRun` does in its transaction: the cost booked, the hold dropped. */
  settle(holdId: string, costUsd: number): void {
    this.holds.delete(holdId);
    this.settled = {
      todayUsd: this.settled.todayUsd + costUsd,
      monthUsd: this.settled.monthUsd + costUsd,
    };
  }

  #inFlight(): ExtractionSpend {
    const held = [...this.holds.values()].reduce((sum, amount) => sum + amount, 0);
    return { todayUsd: this.settled.todayUsd + held, monthUsd: this.settled.monthUsd + held };
  }
}
