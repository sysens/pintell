import { Injectable } from '@nestjs/common';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { jvPartners, organizations } from '@pintell/db/schema';
import { and, asc, count, eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export type PartnerRow = typeof jvPartners.$inferSelect;
export type PartnerValues = Pick<
  typeof jvPartners.$inferInsert,
  'name' | 'country' | 'relationship' | 'capability'
>;

/** An organization's JV partners; every read and write is scoped to it. */
@Injectable()
export class PartnersRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  list(organizationId: string): Promise<PartnerRow[]> {
    return this.database.db
      .select()
      .from(jvPartners)
      .where(eq(jvPartners.organizationId, organizationId))
      .orderBy(asc(jvPartners.name), asc(jvPartners.id));
  }

  async find(organizationId: string, id: string): Promise<PartnerRow | null> {
    const [row] = await this.database.db
      .select()
      .from(jvPartners)
      .where(and(eq(jvPartners.organizationId, organizationId), eq(jvPartners.id, id)))
      .limit(1);
    return row ?? null;
  }

  transaction<Result>(work: (tx: Executor) => Promise<Result>): Promise<Result> {
    return this.database.db.transaction(work);
  }

  /**
   * Holds the organization's row until `tx` ends, so two concurrent saves are
   * checked one after the other (the partner cap). `NO KEY UPDATE` leaves
   * other tables' foreign-key checks on the row unblocked.
   */
  async lockOrganization(organizationId: string, tx: Executor): Promise<void> {
    await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .for('no key update');
  }

  async count(organizationId: string, tx: Executor = this.database.db): Promise<number> {
    const [row] = await tx
      .select({ total: count() })
      .from(jvPartners)
      .where(eq(jvPartners.organizationId, organizationId));
    return row?.total ?? 0;
  }

  async create(
    organizationId: string,
    values: PartnerValues,
    tx: Executor = this.database.db,
  ): Promise<PartnerRow> {
    const [row] = await tx
      .insert(jvPartners)
      .values({ organizationId, ...values })
      .returning();
    if (row === undefined) {
      throw new Error('partner insert returned no row');
    }
    return row;
  }

  async update(
    organizationId: string,
    id: string,
    values: PartnerValues,
    now: Date,
    tx: Executor = this.database.db,
  ): Promise<PartnerRow | null> {
    const [row] = await tx
      .update(jvPartners)
      .set({ ...values, updatedAt: now })
      .where(and(eq(jvPartners.organizationId, organizationId), eq(jvPartners.id, id)))
      .returning();
    return row ?? null;
  }

  async remove(organizationId: string, id: string): Promise<boolean> {
    const deleted = await this.database.db
      .delete(jvPartners)
      .where(and(eq(jvPartners.organizationId, organizationId), eq(jvPartners.id, id)))
      .returning({ id: jvPartners.id });
    return deleted.length > 0;
  }
}
