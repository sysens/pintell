import { Injectable } from '@nestjs/common';
import type {
  OrganizationKind,
  OrganizationRole,
  OrganizationStatus,
  Plan,
} from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { organizationMembers, organizations, users } from '@pintell/db/schema';
import { and, eq, isNull } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export interface UserRow {
  readonly id: string;
  readonly email: string | null;
  readonly fullName: string | null;
  readonly imageUrl: string | null;
}

export interface OrganizationRow {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
  readonly status: OrganizationStatus;
  readonly plan: Plan;
  readonly kind: OrganizationKind | null;
  readonly createdAt: Date;
  /** Null when the membership has not been mirrored yet. */
  readonly memberRole: OrganizationRole | null;
}

/** Reads behind `GET /v1/me`: one row each, by primary key. */
@Injectable()
export class AccountReader {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  async user(userId: string): Promise<UserRow | null> {
    const [row] = await this.database.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        imageUrl: users.imageUrl,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async organization(organizationId: string, userId: string): Promise<OrganizationRow | null> {
    const [row] = await this.database.db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        status: organizations.status,
        plan: organizations.plan,
        kind: organizations.kind,
        createdAt: organizations.createdAt,
        memberRole: organizationMembers.role,
      })
      .from(organizations)
      .leftJoin(
        organizationMembers,
        and(
          eq(organizationMembers.organizationId, organizations.id),
          eq(organizationMembers.userId, userId),
        ),
      )
      .where(and(eq(organizations.id, organizationId), isNull(organizations.deletedAt)))
      .limit(1);
    return row ?? null;
  }
}
