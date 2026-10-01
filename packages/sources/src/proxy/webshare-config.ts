import { z } from 'zod';

export const webshareProxySchema = z.object({
  host: z.ipv4(),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().min(1),
  password: z.string().min(1),
});
export type WebshareProxy = z.infer<typeof webshareProxySchema>;

export const webshareEnvSchema = z.object({
  WEBSHARE_PROXY_FILE: z.string().trim().min(1).optional(),
  WEBSHARE_API_KEY: z.string().trim().min(1).optional(),
  WEBSHARE_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(10),
  WEBSHARE_COOLDOWN_MS: z.coerce.number().int().min(1000).default(300_000),
  WEBSHARE_RETRY_DELAY_MS: z.coerce.number().int().min(1000).default(2000),
});

export interface WebshareConfig {
  readonly filePath: string | undefined;
  readonly apiKey: string | undefined;
  readonly maxAttempts: number;
  readonly cooldownMs: number;
  readonly retryDelayMs: number;
}

export class WebshareError extends Error {
  constructor(message: string) {
    super(`Webshare: ${message}`);
    this.name = 'WebshareError';
  }
}

export function loadWebshareConfig(env: NodeJS.ProcessEnv): WebshareConfig | undefined {
  const parsed = webshareEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new WebshareError('invalid environment configuration');
  }
  const values = parsed.data;
  if (values.WEBSHARE_PROXY_FILE === undefined && values.WEBSHARE_API_KEY === undefined) {
    return undefined;
  }
  return {
    filePath: values.WEBSHARE_PROXY_FILE,
    apiKey: values.WEBSHARE_API_KEY,
    maxAttempts: values.WEBSHARE_MAX_ATTEMPTS,
    cooldownMs: values.WEBSHARE_COOLDOWN_MS,
    retryDelayMs: values.WEBSHARE_RETRY_DELAY_MS,
  };
}

/** Parse Webshare's documented ip:port:username:password download format. */
export function parseWebshareProxyFile(text: string): WebshareProxy[] {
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
