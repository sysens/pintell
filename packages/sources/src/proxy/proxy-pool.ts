import type { Clock } from '../http/timing.js';
import { systemClock } from '../http/timing.js';
import { WebshareError, type WebshareProxy } from './webshare-config.js';

interface ProxySlot {
  readonly proxy: WebshareProxy;
  blockedUntil: number;
}

/** A failed IP rests in cooldown; successful sessions keep the same IP. */
export class WebshareProxyPool {
  private readonly slots: ProxySlot[];
  private index = 0;

  constructor(
    proxies: readonly WebshareProxy[],
    private readonly cooldownMs = 300_000,
    private readonly clock: Clock = systemClock,
  ) {
    if (proxies.length === 0) {
      throw new WebshareError('proxy pool is empty');
    }
    this.slots = proxies.map((proxy) => ({ proxy, blockedUntil: 0 }));
  }

  get size(): number {
    return this.slots.length;
  }

  select(excluded: ReadonlySet<string> = new Set()): WebshareProxy {
    const now = this.clock().getTime();
    for (let offset = 0; offset < this.slots.length; offset += 1) {
      const index = (this.index + offset) % this.slots.length;
      const slot = this.slots[index];
      if (slot !== undefined && slot.blockedUntil <= now && !excluded.has(slot.proxy.host)) {
        this.index = index;
        return slot.proxy;
      }
    }
    throw new WebshareError('all proxy IPs are cooling down or have already been attempted');
  }

  block(proxy: WebshareProxy): void {
    const slot = this.slots.find(
      (entry) => entry.proxy.host === proxy.host && entry.proxy.port === proxy.port,
    );
    if (slot !== undefined) {
      slot.blockedUntil = this.clock().getTime() + this.cooldownMs;
      this.index = (this.slots.indexOf(slot) + 1) % this.slots.length;
    }
  }
}
