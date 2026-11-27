import type { Clock } from '../http/timing.js';
import { systemClock } from '../http/timing.js';
import { type ProxyEndpoint, ProxyError, exitKey } from './proxy-endpoint.js';

interface ProxySlot {
  readonly proxy: ProxyEndpoint;
  blockedUntil: number;
}

/** A failed exit rests in cooldown; successful sessions keep the same exit. */
export class ProxyPool {
  private readonly slots: ProxySlot[];
  private index = 0;

  constructor(
    proxies: readonly ProxyEndpoint[],
    private readonly cooldownMs = 300_000,
    private readonly clock: Clock = systemClock,
  ) {
    if (proxies.length === 0) {
      throw new ProxyError('proxy pool is empty');
    }
    this.slots = proxies.map((proxy) => ({ proxy, blockedUntil: 0 }));
  }

  get size(): number {
    return this.slots.length;
  }

  /** The current proxy, or the next one that is neither cooling down nor in `excluded` (exit keys). */
  select(excluded: ReadonlySet<string> = new Set()): ProxyEndpoint {
    const now = this.clock().getTime();
    for (let offset = 0; offset < this.slots.length; offset += 1) {
      const index = (this.index + offset) % this.slots.length;
      const slot = this.slots[index];
      if (slot !== undefined && slot.blockedUntil <= now && !excluded.has(exitKey(slot.proxy))) {
        this.index = index;
        return slot.proxy;
      }
    }
    throw new ProxyError('all proxy exits are cooling down or have already been attempted');
  }

  block(proxy: ProxyEndpoint): void {
    const slot = this.slots.find(
      (entry) => entry.proxy.host === proxy.host && entry.proxy.port === proxy.port,
    );
    if (slot !== undefined) {
      slot.blockedUntil = this.clock().getTime() + this.cooldownMs;
      this.index = (this.slots.indexOf(slot) + 1) % this.slots.length;
    }
  }
}
