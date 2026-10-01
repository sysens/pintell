import { Injectable } from '@nestjs/common';
import {
  type Authz,
  type CachedAuthz,
  type CheckInput,
  type EntityType,
  type LookupEntitiesInput,
  PLATFORM_ID,
  withDecisionCache,
} from '@pintell/authz';
import { CONSOLE_MODULES, type ConsoleModule } from '@pintell/contracts';

import { InjectAuthz } from './authz.tokens.js';

/**
 * How long a Permify answer is reused in this process. A revoked membership or
 * console grant stays effective for at most this long; a write that must be seen
 * at once passes its snap token, which is part of the cache key.
 */
const DECISION_TTL_MS = 3000;
const DECISION_CACHE_ENTRIES = 20_000;
/** Lookups page by 100; ten pages bound the work one request can cause. */
const MAX_LOOKUP_PAGES = 10;

/**
 * Permission checks for the request path. Every failure to get an answer throws
 * `AuthzUnavailableError` (→ 503); nothing here ever turns an outage into "allowed".
 */
@Injectable()
export class PermissionsService {
  private readonly decisions: CachedAuthz;

  constructor(@InjectAuthz() private readonly authz: Authz) {
    this.decisions = withDecisionCache(authz, {
      ttlMs: DECISION_TTL_MS,
      maxEntries: DECISION_CACHE_ENTRIES,
    });
  }

  check<Entity extends EntityType>(input: CheckInput<Entity>): Promise<boolean> {
    return this.decisions.check(input);
  }

  /** Every id the subject holds `permission` on, across pages (bounded). */
  async lookupEntityIds<Entity extends EntityType>(
    input: Omit<LookupEntitiesInput<Entity>, 'continuousToken'>,
  ): Promise<string[]> {
    const ids: string[] = [];
    let continuousToken: string | undefined;
    for (let page = 0; page < MAX_LOOKUP_PAGES; page += 1) {
      const result = await this.authz.lookupEntityIds({
        ...input,
        ...(continuousToken === undefined ? {} : { continuousToken }),
      });
      ids.push(...result.ids);
      if (result.continuousToken === null) {
        break;
      }
      continuousToken = result.continuousToken;
    }
    return ids;
  }

  isPlatformAdmin(userId: string): Promise<boolean> {
    return this.check({
      entity: { type: 'platform', id: PLATFORM_ID },
      permission: 'administer',
      subject: { type: 'user', id: userId },
    });
  }

  /** Console screens the user may open; all of them for a platform administrator. */
  async consoleModules(userId: string, isPlatformAdmin: boolean): Promise<ConsoleModule[]> {
    if (isPlatformAdmin) {
      return [...CONSOLE_MODULES];
    }
    const ids = await this.lookupEntityIds({
      entityType: 'console_module',
      permission: 'open',
      subject: { type: 'user', id: userId },
    });
    // Filtering the known list (rather than parsing the ids) also drops tuples left
    // behind for a module that no longer exists.
    const granted = new Set(ids);
    return CONSOLE_MODULES.filter((module) => granted.has(module));
  }

  /** Forget cached decisions after a bulk relationship change made by this process. */
  clearDecisions(): void {
    this.decisions.clear();
  }
}
