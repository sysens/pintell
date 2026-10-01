import { createHash } from 'node:crypto';

import type { Redis } from '@pintell/server-kit';

/** Whatever a script returns; callers validate it with a schema. */
export type ScriptReply = Awaited<ReturnType<Redis['eval']>>;

/** Runs one Lua script with `keys` (KEYS[]) and `args` (ARGV[]). */
export type ScriptRunner = (
  keys: readonly string[],
  args: readonly (string | number)[],
) => Promise<ScriptReply>;

function isNoScript(error: Error): boolean {
  return error.message.startsWith('NOSCRIPT');
}

/**
 * `EVALSHA` with a fallback to `EVAL` when the server does not have the script
 * cached yet (first call after a Redis restart or failover): the script body
 * travels once per server instead of on every call.
 */
export function redisScript(redis: Pick<Redis, 'eval' | 'evalsha'>, source: string): ScriptRunner {
  const sha = createHash('sha1').update(source).digest('hex');
  return async (keys, args) => {
    try {
      return await redis.evalsha(sha, keys.length, ...keys, ...args);
    } catch (error) {
      if (error instanceof Error && isNoScript(error)) {
        return redis.eval(source, keys.length, ...keys, ...args);
      }
      throw error;
    }
  };
}
