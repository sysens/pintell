import { Injectable } from '@nestjs/common';
import type { DatabaseHandle } from '@pintell/db';
import { users } from '@pintell/db/schema';
import { and, eq, isNotNull } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

/**
 * People whose super-admin a console operator revoked. The environment's
 * bootstrap list seeds the first super-admins on every Clerk sync; without
 * this record a revoked address would be granted again by its next webhook.
 */
export abstract class RevokedSuperAdmins {
  abstract has(userId: string): Promise<boolean>;
}

@Injectable()
export class DrizzleRevokedSuperAdmins extends RevokedSuperAdmins {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {
    super();
  }

  async has(userId: string): Promise<boolean> {
    const [row] = await this.database.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), isNotNull(users.superAdminRevokedAt)))
      .limit(1);
    return row !== undefined;
  }
}
