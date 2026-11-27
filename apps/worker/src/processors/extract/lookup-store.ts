import {
  type ErrorCode,
  EXPERT_LOOKUP_KEYS,
  type ExpertLookupEmail,
  expertLookupEmailSchema,
  type ExpertLookupPosition,
  expertLookupPositionSchema,
  type ExpertLookupProject,
  expertLookupProjectSchema,
} from '@pintell/contracts';
import type { Database } from '@pintell/db';
import { expertLookups, experts, organizations, users } from '@pintell/db/schema';
import type { Redis } from '@pintell/server-kit';
import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { DATABASE, REDIS_CACHE } from '../../infra/tokens.js';

/** A failed lookup shows as failed for this long, then the expert can be asked about again quietly. */
const FAILURE_TTL_SECONDS = 10 * 60;

/** Whom a lookup is about, as the gateway is asked about them. */
export interface LookupSubject {
  readonly id: string;
  readonly fullName: string;
  readonly linkedinUrl: string | null;
}

/** What one lookup found, and what it cost at the gateway. */
export interface LookupFound {
  readonly organizationId: string;
  readonly userId: string;
  readonly positions: readonly ExpertLookupPosition[];
  readonly project: ExpertLookupProject | null;
  readonly workEmail: ExpertLookupEmail | null;
  readonly personalEmail: ExpertLookupEmail | null;
  readonly costMicro: number;
  readonly callIds: readonly string[];
  readonly checkedAt: Date;
}

/**
 * What a lookup reads and leaves: the expert it is about, and what was found
 * (`expert_lookups`, one row per expert), where the API reads it. That a
 * lookup is under way is a note in Redis (`EXPERT_LOOKUP_KEYS.run`), which the
 * API sets and this store clears.
 */
export abstract class ExpertLookupStore {
  abstract expert(expertId: string): Promise<LookupSubject | null>;
  /** Keeps the lookup as the expert's latest: an earlier one is replaced. */
  abstract save(expertId: string, found: LookupFound): Promise<void>;
  /**
   * Ends the lookup: the expert stops showing as being looked up — as failed
   * for a while when `failure` says why nothing was found out.
   */
  abstract finish(expertId: string, failure: ErrorCode | null): Promise<void>;
}

@Injectable()
export class DrizzleExpertLookupStore extends ExpertLookupStore {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(REDIS_CACHE) private readonly redis: Redis,
  ) {
    super();
  }

  async expert(expertId: string): Promise<LookupSubject | null> {
    const [row] = await this.db
      .select({ id: experts.id, fullName: experts.fullName, linkedinUrl: experts.linkedinUrl })
      .from(experts)
      .where(eq(experts.id, expertId))
      .limit(1);
    return row ?? null;
  }

  async save(expertId: string, found: LookupFound): Promise<void> {
    const lookup = {
      // Whoever asked may be gone by now: an asker that no longer exists is recorded as unknown.
      organizationId: sql<
        string | null
      >`(select ${organizations.id} from ${organizations} where ${organizations.id} = ${found.organizationId})`,
      requestedByUserId: sql<
        string | null
      >`(select ${users.id} from ${users} where ${users.id} = ${found.userId})`,
      positions: z.array(expertLookupPositionSchema).parse(found.positions),
      project: found.project === null ? null : expertLookupProjectSchema.parse(found.project),
      workEmail: found.workEmail === null ? null : expertLookupEmailSchema.parse(found.workEmail),
      personalEmail:
        found.personalEmail === null ? null : expertLookupEmailSchema.parse(found.personalEmail),
      costMicro: found.costMicro,
      callIds: [...found.callIds],
      checkedAt: found.checkedAt,
    };
    await this.db
      .insert(expertLookups)
      .values({ expertId, ...lookup })
      .onConflictDoUpdate({ target: expertLookups.expertId, set: lookup });
  }

  async finish(expertId: string, failure: ErrorCode | null): Promise<void> {
    const key = EXPERT_LOOKUP_KEYS.run(expertId);
    if (failure === null) {
      await this.redis.del(key);
    } else {
      await this.redis.set(key, `failed:${failure}`, 'EX', FAILURE_TTL_SECONDS);
    }
  }
}
