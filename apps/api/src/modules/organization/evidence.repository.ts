import { Injectable } from '@nestjs/common';
import { EVIDENCE_FIELD, type VendorCapability } from '@pintell/contracts';
import type { DatabaseHandle } from '@pintell/db';
import { evidenceDocuments, jvPartners, vendorProfiles } from '@pintell/db/schema';
import { and, desc, eq } from 'drizzle-orm';

import { InjectDatabase } from '../../infrastructure/database/database.module.js';

export type EvidenceRow = typeof evidenceDocuments.$inferSelect;
export type EvidenceInsert = typeof evidenceDocuments.$inferInsert;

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

  /** Ids of the documents that can back a fact: uploaded and verified. */
  async storedIds(organizationId: string): Promise<Set<string>> {
    const rows = await this.database.db
      .select({ id: evidenceDocuments.id })
      .from(evidenceDocuments)
      .where(
        and(
          eq(evidenceDocuments.organizationId, organizationId),
          eq(evidenceDocuments.status, 'stored'),
        ),
      );
    return new Set(rows.map((row) => row.id));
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
      if (profile !== undefined) {
        await tx
          .update(vendorProfiles)
          .set({ capability: withoutEvidence(profile.capability, id), updatedAt: new Date() })
          .where(eq(vendorProfiles.organizationId, organizationId));
      }
      const partners = await tx
        .select({ id: jvPartners.id, capability: jvPartners.capability })
        .from(jvPartners)
        .where(eq(jvPartners.organizationId, organizationId))
        .for('update');
      for (const partner of partners) {
        await tx
          .update(jvPartners)
          .set({ capability: withoutEvidence(partner.capability, id), updatedAt: new Date() })
          .where(eq(jvPartners.id, partner.id));
      }
      return true;
    });
  }
}
