import type { Database } from '../client.js';
import { excluded } from '../helpers/upsert.js';
import { quotaPolicy } from '../schema/accounts.js';
import { requirementKeys } from '../schema/compliance-runs.js';
import { expertCategories, expertTypes } from '../schema/experts.js';
import { expertCategoryRows } from './expert-categories.js';
import { INITIAL_QUOTA_POLICY } from './quota-policy.js';
import { requirementKeyRows } from './requirement-keys.js';
import { expertFamilyRows, expertRoleRows } from './taxonomy/index.js';

export interface SeedSummary {
  expertTypes: number;
  expertCategoriesInserted: number;
  requirementKeys: number;
  quotaPolicyInserted: boolean;
}

const expertTypeUpdate = {
  parentSlug: excluded(expertTypes.parentSlug),
  nameEn: excluded(expertTypes.nameEn),
  nameUz: excluded(expertTypes.nameUz),
  nameRu: excluded(expertTypes.nameRu),
  signalTerms: excluded(expertTypes.signalTerms),
  position: excluded(expertTypes.position),
};

/**
 * Loads the reference data every environment needs, idempotently, in one
 * transaction. Ownership decides the conflict rule:
 *
 * - expert taxonomy and canonical requirement keys are shipped vocabulary the
 *   code relies on, so a re-seed updates them in place;
 * - expert categories and the quota policy belong to operators once created,
 *   so an existing row is left exactly as the console last saved it.
 */
export async function seedReferenceData(db: Database): Promise<SeedSummary> {
  return db.transaction(async (tx) => {
    // Families first: the depth trigger and the parent FK read them.
    const families = expertFamilyRows();
    const roles = expertRoleRows();
    for (const rows of [families, roles]) {
      await tx
        .insert(expertTypes)
        .values(rows)
        .onConflictDoUpdate({ target: expertTypes.slug, set: expertTypeUpdate });
    }

    const categories = await tx
      .insert(expertCategories)
      .values(expertCategoryRows())
      .onConflictDoNothing({ target: expertCategories.slug })
      .returning({ id: expertCategories.id });

    const keys = requirementKeyRows();
    await tx
      .insert(requirementKeys)
      .values(keys)
      .onConflictDoUpdate({
        target: requirementKeys.key,
        set: {
          labelEn: excluded(requirementKeys.labelEn),
          labelUz: excluded(requirementKeys.labelUz),
          labelRu: excluded(requirementKeys.labelRu),
          description: excluded(requirementKeys.description),
          isCanonical: excluded(requirementKeys.isCanonical),
        },
      });

    const policy = await tx
      .insert(quotaPolicy)
      .values(INITIAL_QUOTA_POLICY)
      .onConflictDoNothing({ target: quotaPolicy.id })
      .returning({ id: quotaPolicy.id });

    return {
      expertTypes: families.length + roles.length,
      expertCategoriesInserted: categories.length,
      requirementKeys: keys.length,
      quotaPolicyInserted: policy.length > 0,
    };
  });
}
