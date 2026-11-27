import { z } from 'zod';

import { type ProxyEndpoint, ProxyError } from './proxy-endpoint.js';

const HOST_NAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u;
const MAX_PORT = 65_535;

/**
 * Decodo's datacenter gateway. One host answers for the whole plan and binds a
 * static IP to each port from 10001 up, as many ports as the plan holds IPs
 * (a port past the last one wraps around to the first IP; port 10000 changes
 * IP on every request and is not used). So the pool needs the count, not a list.
 */
export const decodoEnvSchema = z.object({
  DECODO_USERNAME: z.string().trim().min(1).optional(),
  DECODO_PASSWORD: z.string().trim().min(1).optional(),
  /** Static IPs in the plan: one gateway port each, counted from `DECODO_FIRST_PORT`. */
  DECODO_IP_COUNT: z.coerce.number().int().min(1).max(1000).optional(),
  DECODO_HOST: z
    .string()
    .trim()
    .toLowerCase()
    .regex(HOST_NAME, 'must be a host name')
    .default('dc.decodo.com'),
  DECODO_FIRST_PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(10_001),
});
type DecodoEnv = z.output<typeof decodoEnvSchema>;

export interface DecodoConfig {
  readonly host: string;
  readonly firstPort: number;
  /** Static IPs in the plan. */
  readonly count: number;
  readonly username: string;
  readonly password: string;
}

export class DecodoError extends ProxyError {
  constructor(message: string) {
    super(`Decodo: ${message}`);
    this.name = 'DecodoError';
  }
}

const REQUIRED_TOGETHER = ['DECODO_USERNAME', 'DECODO_PASSWORD', 'DECODO_IP_COUNT'] as const;

/** Reports a half-configured gateway against each variable still missing. */
export function checkDecodoEnv(env: DecodoEnv, context: z.RefinementCtx): void {
  const missing = REQUIRED_TOGETHER.filter((variable) => env[variable] === undefined);
  if (missing.length > 0 && missing.length < REQUIRED_TOGETHER.length) {
    for (const variable of missing) {
      context.addIssue({
        code: 'custom',
        path: [variable],
        message: `${REQUIRED_TOGETHER.join(', ')} must be configured together`,
      });
    }
  }
  if (
    env.DECODO_IP_COUNT !== undefined &&
    env.DECODO_FIRST_PORT + env.DECODO_IP_COUNT - 1 > MAX_PORT
  ) {
    context.addIssue({
      code: 'custom',
      path: ['DECODO_IP_COUNT'],
      message: `ports from DECODO_FIRST_PORT would pass ${MAX_PORT}`,
    });
  }
}

/** The gateway the environment names, or undefined when it names none. */
export function decodoConfigFrom(env: DecodoEnv): DecodoConfig | undefined {
  if (
    env.DECODO_USERNAME === undefined ||
    env.DECODO_PASSWORD === undefined ||
    env.DECODO_IP_COUNT === undefined
  ) {
    return undefined;
  }
  return {
    host: env.DECODO_HOST,
    firstPort: env.DECODO_FIRST_PORT,
    count: env.DECODO_IP_COUNT,
    username: env.DECODO_USERNAME,
    password: env.DECODO_PASSWORD,
  };
}

/** One endpoint per static IP of the plan: the gateway on consecutive ports. */
export function decodoProxies(config: DecodoConfig): ProxyEndpoint[] {
  if (config.count < 1 || config.firstPort + config.count - 1 > MAX_PORT) {
    throw new DecodoError('the configured IP count does not fit the gateway ports');
  }
  return Array.from({ length: config.count }, (_, index) => ({
    host: config.host,
    port: config.firstPort + index,
    username: config.username,
    password: config.password,
  }));
}
