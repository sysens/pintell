import {
  EVIDENCE_FIELD,
  isVocabularyCode,
  PROFILE_COLLECTIONS,
  PROFILE_SCALAR_FIELDS,
  type ProfileFieldSpec,
  type ProfileValue,
  type VendorCapability,
} from '@pintell/contracts';

export type ProfileIssueCode =
  'unknown_evidence' | 'unknown_code' | 'duplicate_contract' | 'wrong_type';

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

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isMoneyValue(value: ProfileValue): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function inOptions(spec: ProfileFieldSpec, value: string | number): boolean {
  const options: readonly (string | number)[] | undefined = spec.options;
  return options === undefined || options.includes(value);
}

/**
 * Whether a value has the shape its field reads: a degree typed as "masters"
 * where the scale holds 2, or a year as text, would leave every criterion on
 * it open for good. The editor never sends such values; the API refuses them.
 */
function kindMatches(spec: ProfileFieldSpec, value: ProfileValue): boolean {
  switch (spec.kind) {
    case 'money':
      return isMoneyValue(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) && inOptions(spec, value);
    case 'year':
      return typeof value === 'number' && Number.isInteger(value) && value >= 1900 && value <= 2100;
    case 'boolean':
      return typeof value === 'boolean';
    case 'date':
      return typeof value === 'string' && ISO_DATE.test(value);
    case 'text':
    case 'code':
      return typeof value === 'string' && inOptions(spec, value);
    case 'codes':
    case 'texts':
    case 'evidence':
      return Array.isArray(value);
  }
}

function valueIssue(
  spec: ProfileFieldSpec | undefined,
  value: ProfileValue,
): ProfileIssueCode | null {
  if (spec === undefined) {
    return null;
  }
  if (!kindMatches(spec, value)) {
    return 'wrong_type';
  }
  return codeIssue(spec, value) ? 'unknown_code' : null;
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
    const issue = value === null ? null : valueIssue(spec, value);
    if (issue !== null) {
      issues.push({ path: ['scalars', key], code: issue });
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
        const issue = value === null ? null : valueIssue(spec, value);
        if (issue !== null) {
          issues.push({ path: ['collections', entity, index, key], code: issue });
        }
      }
      const evidence = record[EVIDENCE_FIELD];
      if (evidence !== undefined && evidence !== null && unknownIds(evidence, storedEvidence)) {
        issues.push({
          path: ['collections', entity, index, EVIDENCE_FIELD],
          code: 'unknown_evidence',
        });
      }
      const number = record.contract_number;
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
