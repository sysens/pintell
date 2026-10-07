import { Injectable } from '@nestjs/common';
import { EVIDENCE_FIELD, type VendorCapability, vendorCapabilitySchema } from '@pintell/contracts';
import type { DatabaseHandle, Executor } from '@pintell/db';
import { evidenceDocuments, jvPartners, vendorProfiles } from '@pintell/db/schema';
import { and, count, desc, eq, lt, sql } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export type EvidenceRow = typeof evidenceDocuments.$inferSelect;
export type EvidenceInsert = typeof evidenceDocuments.$inferInsert;

/**
 * The stored capability without one evidence id, or null when it no longer
 * parses (an older release's shape): such a profile is left exactly as it is
 * rather than rewritten, and deletion is never blocked by it.
 */
function unlinked(capability: VendorCapability, id: string): VendorCapability | null {
  const parsed = vendorCapabilitySchema.safeParse(capability);
  return parsed.success ? withoutEvidence(parsed.data, id) : null;
}

/** The capability with one evidence id removed from every scalar and record that names it. */
export function withoutEvidence(capability: VendorCapability, id: string): VendorCapability {
  const evidence = Object.fromEntries(
    Object.entries(capability.evidence ?? {}).map(([key, ids]) => [
      key,
      ids.filter((other) => other !== id),
    ]),
  );
  const collections = Object.fromEntries(
    Object.entries(capability.collections).map(([entity, records]) => [
      entity,
      records.map((record) => {
        const ids = record[EVIDENCE_FIELD];
        return Array.isArray(ids)
          ? { ...record, [EVIDENCE_FIELD]: ids.filter((other) => other !== id) }
          : record;
      }),
    ]),
  );
  return { ...capability, evidence, collections };
}

/** An organization's evidence documents; every read and write is scoped to it. */
@Injectable()
export class EvidenceRepository {
  constructor(@InjectDatabase() private readonly database: DatabaseHandle) {}

  list(organizationId: string): Promise<EvidenceRow[]> {
    return this.database.db
      .select()
      .from(evidenceDocuments)
      .where(eq(evidenceDocuments.organizationId, organizationId))
      .orderBy(desc(evidenceDocuments.createdAt), desc(evidenceDocuments.id));
  }

  async find(organizationId: string, id: string): Promise<EvidenceRow | null> {
    const [row] = await this.database.db
      .select()
      .from(evidenceDocuments)
      .where(
        and(eq(evidenceDocuments.organizationId, organizationId), eq(evidenceDocuments.id, id)),
      )
      .limit(1);
    return row ?? null;
  }

  async create(values: EvidenceInsert): Promise<EvidenceRow> {
    const [row] = await this.database.db.insert(evidenceDocuments).values(values).returning();
    if (row === undefined) {
      throw new Error('evidence insert returned no row');
    }
    return row;
  }

  async markStored(organizationId: string, id: string, now: Date): Promise<EvidenceRow | null> {
    const [row] = await this.database.db
      .update(evidenceDocuments)
      .set({ status: 'stored', storedAt: now })
      .where(
        and(eq(evidenceDocuments.organizationId, organizationId), eq(evidenceDocuments.id, id)),
      )
      .returning();
    return row ?? null;
  }

  /**
   * Ids of the documents that can back a fact: uploaded and verified. Inside a
   * save, `tx` locks them (`FOR SHARE`) so a deletion cannot commit between the
   * check and the write and leave a fact pointing at nothing.
   */
  async storedIds(organizationId: string, tx?: Executor): Promise<Set<string>> {
    const query = (tx ?? this.database.db)
      .select({ id: evidenceDocuments.id })
      .from(evidenceDocuments)
      .where(
        and(
          eq(evidenceDocuments.organizationId, organizationId),
          eq(evidenceDocuments.status, 'stored'),
        ),
      );
    const rows = tx === undefined ? await query : await query.for('share');
    return new Set(rows.map((row) => row.id));
  }

  /** The organization's documents and their bytes, uploads still pending included. */
  async usage(organizationId: string): Promise<{ documents: number; bytes: number }> {
    const [row] = await this.database.db
      .select({
        documents: count(),
        bytes: sql<string>`coalesce(sum(${evidenceDocuments.sizeBytes}), 0)::text`,
      })
      .from(evidenceDocuments)
      .where(eq(evidenceDocuments.organizationId, organizationId));
    return { documents: row?.documents ?? 0, bytes: Number(row?.bytes ?? '0') };
  }

  /** Drops uploads never completed before `before`; their tickets have long expired. */
  async dropAbandoned(organizationId: string, before: Date): Promise<string[]> {
    const dropped = await this.database.db
      .delete(evidenceDocuments)
      .where(
        and(
          eq(evidenceDocuments.organizationId, organizationId),
          eq(evidenceDocuments.status, 'awaiting_upload'),
          lt(evidenceDocuments.createdAt, before),
        ),
      )
      .returning({ id: evidenceDocuments.id });
    return dropped.map((row) => row.id);
  }

  /**
   * Deletes the row and unlinks it from the profile and the partners' profiles
   * in one transaction, so no fact keeps pointing at a document that no longer
   * proves it.
   */
  async remove(organizationId: string, id: string): Promise<boolean> {
    return this.database.db.transaction(async (tx) => {
      const deleted = await tx
        .delete(evidenceDocuments)
        .where(
          and(eq(evidenceDocuments.organizationId, organizationId), eq(evidenceDocuments.id, id)),
        )
        .returning({ id: evidenceDocuments.id });
      if (deleted.length === 0) {
        return false;
      }
      const [profile] = await tx
        .select({ capability: vendorProfiles.capability })
        .from(vendorProfiles)
        .where(eq(vendorProfiles.organizationId, organizationId))
        .for('update');
      const profileCapability = profile === undefined ? null : unlinked(profile.capability, id);
      if (profileCapability !== null) {
        await tx
          .update(vendorProfiles)
          .set({ capability: profileCapability, updatedAt: new Date() })
          .where(eq(vendorProfiles.organizationId, organizationId));
      }
      const partners = await tx
        .select({ id: jvPartners.id, capability: jvPartners.capability })
        .from(jvPartners)
        .where(eq(jvPartners.organizationId, organizationId))
        .for('update');
      for (const partner of partners) {
        const capability = unlinked(partner.capability, id);
        if (capability !== null) {
          await tx
            .update(jvPartners)
            .set({ capability, updatedAt: new Date() })
            .where(eq(jvPartners.id, partner.id));
        }
      }
      return true;
    });
  }
}
