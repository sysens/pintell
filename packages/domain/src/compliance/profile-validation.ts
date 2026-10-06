import {
  EVIDENCE_FIELD,
  isVocabularyCode,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  type ProfileFieldSpec,
  type ProfileValue,
  type VendorCapability,
} from '@pintell/contracts';

export type ProfileIssueCode = 'unknown_evidence' | 'unknown_code' | 'duplicate_contract';

export interface ProfileIssue {
  readonly path: readonly (string | number)[];
  readonly code: ProfileIssueCode;
}

function codeIssue(spec: ProfileFieldSpec | undefined, value: ProfileValue): boolean {
  if (spec?.vocabulary === undefined) {
    return false;
  }
  const vocabulary = spec.vocabulary;
  if (spec.kind === 'code') {
    return typeof value === 'string' && !isVocabularyCode(vocabulary, value);
  }
  if (spec.kind === 'codes') {
    return Array.isArray(value) && value.some((code) => !isVocabularyCode(vocabulary, code));
  }
  return false;
}

function unknownIds(value: ProfileValue | readonly string[], stored: ReadonlySet<string>): boolean {
  return Array.isArray(value) && value.some((id) => !stored.has(id));
}

/**
 * What a saved profile may not contain (M3 Notes, "Sifat qoidalari"): evidence
 * the organization has not stored (a fact cannot be verified by a document it
 * does not hold), a code outside its vocabulary (free text in a coded field
 * would never match a criterion), and one contract entered twice. Fields the
 * editor does not know are left alone: the profile is open by design.
 */
export function profileIssues(
  capability: VendorCapability,
  storedEvidence: ReadonlySet<string>,
): ProfileIssue[] {
  const issues: ProfileIssue[] = [];
  for (const [key, value] of Object.entries(capability.scalars)) {
    const spec = PROFILE_SCALAR_FIELDS.find((field) => field.key === key);
    if (value !== null && codeIssue(spec, value)) {
      issues.push({ path: ['scalars', key], code: 'unknown_code' });
    }
  }
  for (const [key, ids] of Object.entries(capability.evidence ?? {})) {
    if (unknownIds(ids, storedEvidence)) {
      issues.push({ path: ['evidence', key], code: 'unknown_evidence' });
    }
  }
  for (const [entity, records] of Object.entries(capability.collections)) {
    const fields = PROFILE_COLLECTIONS.find((spec) => spec.entity === entity)?.fields ?? [];
    const contractNumbers = new Set<string>();
    records.forEach((record, index) => {
      for (const [key, value] of Object.entries(record)) {
        const spec = fields.find((field) => field.key === key);
        if (value !== null && codeIssue(spec, value)) {
          issues.push({ path: ['collections', entity, index, key], code: 'unknown_code' });
        }
      }
      const evidence = record[EVIDENCE_FIELD];
      if (evidence !== undefined && evidence !== null && unknownIds(evidence, storedEvidence)) {
        issues.push({
          path: ['collections', entity, index, EVIDENCE_FIELD],
          code: 'unknown_evidence',
        });
      }
      const number = record['contract_number'];
      if (entity === 'contracts' && typeof number === 'string' && number.trim() !== '') {
        const key = number.trim().toLowerCase();
        if (contractNumbers.has(key)) {
          issues.push({
            path: ['collections', entity, index, 'contract_number'],
            code: 'duplicate_contract',
          });
        }
        contractNumbers.add(key);
      }
    });
  }
  return issues;
}
