import { z } from 'zod';

import { type ProxyEndpoint, ProxyError } from './proxy-endpoint.js';

export const webshareProxySchema = z.object({
  host: z.ipv4(),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().min(1),
  password: z.string().min(1),
});

/**
 * The three rotation variables govern the whole proxy pool, whichever provider
 * filled it (`ProxyConfig`). Their names predate the second provider and are
 * kept so no deployed environment has to change.
 */
export const webshareEnvSchema = z.object({
  WEBSHARE_PROXY_FILE: z.string().trim().min(1).optional(),
  WEBSHARE_API_KEY: z.string().trim().min(1).optional(),
  WEBSHARE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(10),
  WEBSHARE_COOLDOWN_MS: z.coerce.number().int().min(1000).default(300_000),
  WEBSHARE_RETRY_DELAY_MS: z.coerce.number().int().min(1000).default(2000),
});

/** Where Webshare's proxies are read from: a downloaded list when given, else its API. */
export interface WebshareConfig {
  readonly filePath: string | undefined;
  readonly apiKey: string | undefined;
}

export class WebshareError extends ProxyError {
  constructor(message: string) {
    super(`Webshare: ${message}`);
    this.name = 'WebshareError';
  }
}

/** The Webshare source the environment names, or undefined when it names none. */
export function webshareConfigFrom(
  env: Pick<z.output<typeof webshareEnvSchema>, 'WEBSHARE_PROXY_FILE' | 'WEBSHARE_API_KEY'>,
): WebshareConfig | undefined {
  if (env.WEBSHARE_PROXY_FILE === undefined && env.WEBSHARE_API_KEY === undefined) {
    return undefined;
  }
  return { filePath: env.WEBSHARE_PROXY_FILE, apiKey: env.WEBSHARE_API_KEY };
}

/** Parse Webshare's documented ip:port:username:password download format. */
export function parseWebshareProxyFile(text: string): ProxyEndpoint[] {
  const lines = text
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0 || lines.length > 1000) {
    throw new WebshareError('proxy file must contain between 1 and 1000 records');
  }
  const seen = new Set<string>();
  return lines.map((line, index) => {
    const [host, port, username, ...password] = line.split(':');
    const parsed = webshareProxySchema.safeParse({
      host,
      port,
      username,
      password: password.join(':'),
    });
    if (!parsed.success) {
      throw new WebshareError(`invalid proxy record at line ${index + 1}`);
    }
    const key = `${parsed.data.host}:${parsed.data.port}`;
    if (seen.has(key)) {
      throw new WebshareError(`duplicate proxy endpoint at line ${index + 1}`);
    }
    seen.add(key);
    return parsed.data;
  });
}
