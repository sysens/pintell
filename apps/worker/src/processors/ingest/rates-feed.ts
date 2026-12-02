import { Injectable } from '@nestjs/common';

/**
 * The daily feeds are ~70 kB, the zipped ECB history ~650 kB (2026); anything
 * near this cap is not a central bank answering.
 */
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const FEED_TIMEOUT_MS = 20_000;

/** Reads a rate feed. Fixed, trusted hosts: plain fetch with a deadline and a size cap. */
export abstract class RatesFeed {
  abstract read(url: string, signal: AbortSignal): Promise<string>;
  /** The body as bytes, for a zipped history. */
  abstract readBytes(url: string, signal: AbortSignal): Promise<Uint8Array>;
}

@Injectable()
export class HttpRatesFeed extends RatesFeed {
  async read(url: string, signal: AbortSignal): Promise<string> {
    return new TextDecoder().decode(await this.readBytes(url, signal));
  }

  async readBytes(url: string, signal: AbortSignal): Promise<Uint8Array> {
    const response = await fetch(url, {
      headers: { accept: 'application/xml, text/xml, application/json, application/zip' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(FEED_TIMEOUT_MS)]),
    });
    const host = new URL(url).host;
    if (!response.ok) {
      throw new Error(`${host} answered ${response.status}`);
    }
    const declared = Number(response.headers.get('content-length') ?? '0');
    if (declared > MAX_FEED_BYTES) {
      throw new Error(`${host} feed of ${declared} bytes exceeds the cap`);
    }
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.byteLength > MAX_FEED_BYTES) {
      throw new Error(`${host} feed exceeds the cap`);
    }
    return body;
  }
}
