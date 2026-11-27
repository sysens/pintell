import { readFile } from 'node:fs/promises';

import { z } from 'zod';

import type { ProxyEndpoint } from './proxy-endpoint.js';
import {
  type WebshareConfig,
  WebshareError,
  parseWebshareProxyFile,
  webshareProxySchema,
} from './webshare-config.js';

const API_ORIGIN = 'https://proxy.webshare.io';
const API_PATH = '/api/v2/proxy/list/';
const apiPage = z.object({
  next: z.string().nullable(),
  results: z.array(
    z.object({
      proxy_address: z.ipv4(),
      port: z.number().int().min(1).max(65535),
      username: z.string().min(1),
      password: z.string().min(1),
      valid: z.boolean(),
    }),
  ),
});

export function webshareApiUrl(value: string): URL {
  const url = new URL(value, API_ORIGIN);
  if (
    url.origin !== API_ORIGIN ||
    url.pathname !== API_PATH ||
    url.username !== '' ||
    url.password !== ''
  ) {
    throw new WebshareError('unsafe proxy API pagination destination');
  }
  return url;
}

export async function loadWebshareProxies(
  config: WebshareConfig,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<ProxyEndpoint[]> {
  if (config.filePath !== undefined) {
    let text: string;
    try {
      text = await readFile(config.filePath, { encoding: 'utf8', signal });
    } catch {
      signal?.throwIfAborted();
      throw new WebshareError('cannot read the configured proxy file');
    }
    return parseWebshareProxyFile(text);
  }
  if (config.apiKey === undefined) {
    throw new WebshareError('a proxy file or API key is required');
  }
  let next: string | null = `${API_ORIGIN}${API_PATH}?mode=direct&valid=true&page=1&page_size=100`;
  const proxies: ProxyEndpoint[] = [];
  const seenPages = new Set<string>();
  for (let page = 0; next !== null && page < 10; page += 1) {
    const url = webshareApiUrl(next);
    if (seenPages.has(url.href)) {
      throw new WebshareError('proxy API pagination loop');
    }
    seenPages.add(url.href);
    let response: Response;
    try {
      response = await fetcher(url, {
        headers: { authorization: `Token ${config.apiKey}` },
        redirect: 'error',
        signal:
          signal === undefined
            ? AbortSignal.timeout(15_000)
            : AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
    } catch {
      signal?.throwIfAborted();
      throw new WebshareError('proxy API connection failed');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new WebshareError(`proxy API answered HTTP ${response.status}`);
    }
    const text = await readApiBody(response);
    let parsed: ReturnType<typeof apiPage.safeParse>;
    try {
      parsed = apiPage.safeParse(JSON.parse(text));
    } catch {
      throw new WebshareError('invalid proxy API response');
    }
    if (!parsed.success) {
      throw new WebshareError('invalid proxy API response');
    }
    for (const proxy of parsed.data.results.filter((entry) => entry.valid)) {
      proxies.push(
        webshareProxySchema.parse({
          host: proxy.proxy_address,
          port: proxy.port,
          username: proxy.username,
          password: proxy.password,
        }),
      );
    }
    next = parsed.data.next;
  }
  if (next !== null || proxies.length === 0) {
    throw new WebshareError('proxy API returned an empty or oversized list');
  }
  const distinct = new Map(proxies.map((proxy) => [`${proxy.host}:${proxy.port}`, proxy]));
  return [...distinct.values()];
}

async function readApiBody(response: Response): Promise<string> {
  if (response.body === null) {
    throw new WebshareError('empty proxy API response');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      const bytes = z.instanceof(Uint8Array).parse(chunk.value);
      size += bytes.byteLength;
      if (size > 1_048_576) {
        await reader.cancel();
        throw new WebshareError('proxy API response exceeded its size limit');
      }
      chunks.push(bytes);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}
