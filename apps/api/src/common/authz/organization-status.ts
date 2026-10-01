import { Injectable } from '@nestjs/common';
import type { OrganizationStatus } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { organizations } from '@pintell/db/schema';
import { eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface OrganizationState {
  readonly status: OrganizationStatus;
  readonly deleted: boolean;
}

/**
 * Explains a refused product check: Permify answers yes/no, while the client needs
 * to know whether to show the waiting room, the rejection notice or the organization
 * picker. Read only after a denial, so the happy path costs no query.
 */
export abstract class OrganizationStatusLookup {
  abstract find(organizationId: string): Promise<OrganizationState | null>;
}

@Injectable()
export class DrizzleOrganizationStatusLookup extends OrganizationStatusLookup {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {
    super();
  }

  async find(organizationId: string): Promise<OrganizationState | null> {
    const [row] = await this.database.db
      .select({ status: organizations.status, deletedAt: organizations.deletedAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);
    return row === undefined ? null : { status: row.status, deleted: row.deletedAt !== null };
  }
}
