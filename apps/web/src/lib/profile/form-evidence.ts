import { EVIDENCE_FIELD } from '@pintell/contracts';

import { type FieldValue, listEntries } from './fields';
import type { ProfileFormValues } from './form';

/**
 * The form once a document is deleted: its id is taken out of every scalar's
 * evidence and every record's `evidence_ids`, as the API unlinks it, so the
 * next save does not cite a document the organization no longer holds.
 */
export function formWithoutEvidence(
  values: ProfileFormValues,
  documentId: string,
): ProfileFormValues {
  const strip = (field: FieldValue): FieldValue => {
    const ids = listEntries(field.value);
    return ids.includes(documentId)
      ? { ...field, value: ids.filter((id) => id !== documentId).join('\n') }
      : field;
  };
  return {
    ...values,
    evidence: Object.fromEntries(
      Object.entries(values.evidence).map(([key, field]) => [key, strip(field)]),
    ),
    collections: Object.fromEntries(
      Object.entries(values.collections).map(([entity, collection]) => [
        entity,
        {
          ...collection,
          rows: collection.rows.map((row) => {
            const ids = row[EVIDENCE_FIELD];
            return ids === undefined ? row : { ...row, [EVIDENCE_FIELD]: strip(ids) };
          }),
        },
      ]),
    ),
  };
}
