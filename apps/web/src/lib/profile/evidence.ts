import {
  type AccountType,
  DECLARATION_SCALARS,
  EVIDENCE_CONTENT_TYPES,
  EVIDENCE_FIELD,
  evidenceContentTypeSchema,
  MAX_EVIDENCE_BYTES,
  profileScalarFieldsFor,
  type ProfileScalarSpec,
  type VendorProfile,
} from '@pintell/contracts';

import { uploadFilename } from '@/lib/uploads/files';

/**
 * Whether a document can verify the scalar. A declaration the tender itself
 * asks for (not debarred, no conflict of interest) is settled by the firm's
 * own word, so it takes no evidence (M3 §5).
 */
export function acceptsEvidence(key: string): boolean {
  return !DECLARATION_SCALARS.has(key);
}

const EVIDENCE_SCALARS: Readonly<Record<AccountType, readonly ProfileScalarSpec[]>> = {
  company: profileScalarFieldsFor('company').filter((spec) => acceptsEvidence(spec.key)),
  expert: profileScalarFieldsFor('expert').filter((spec) => acceptsEvidence(spec.key)),
};

/** The editor's scalars a document can verify, in editor order (a stable array). */
export function evidenceScalarsFor(accountType: AccountType): readonly ProfileScalarSpec[] {
  return EVIDENCE_SCALARS[accountType];
}

/**
 * The stored profile once a document is deleted: the API unlinks it from
 * every scalar and record that cited it in the same transaction, and the
 * editor mirrors that rather than reloading the profile.
 */
export function withoutEvidence(profile: VendorProfile, documentId: string): VendorProfile {
  const { capability } = profile;
  const evidence = Object.fromEntries(
    Object.entries(capability.evidence ?? {}).map(([key, ids]) => [
      key,
      ids.filter((id) => id !== documentId),
    ]),
  );
  const collections = Object.fromEntries(
    Object.entries(capability.collections).map(([entity, records]) => [
      entity,
      records.map((record) => {
        const ids = record[EVIDENCE_FIELD];
        return Array.isArray(ids)
          ? { ...record, [EVIDENCE_FIELD]: ids.filter((id) => id !== documentId) }
          : record;
      }),
    ]),
  );
  return { ...profile, capability: { ...capability, evidence, collections } };
}

type EvidenceContentType = (typeof EVIDENCE_CONTENT_TYPES)[number];

const BY_EXTENSION: Readonly<Record<string, EvidenceContentType>> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** The `accept` attribute of the evidence file picker. */
export const EVIDENCE_ACCEPT = [
  ...Object.keys(BY_EXTENSION).map((extension) => `.${extension}`),
  ...EVIDENCE_CONTENT_TYPES,
].join(',');

/** The largest evidence file, in whole megabytes, for the messages. */
export const MAX_EVIDENCE_MB = Math.round(MAX_EVIDENCE_BYTES / (1024 * 1024));

export type EvidenceFileProblem = 'empty' | 'too_large' | 'unsupported_type';

export type CheckedEvidenceFile =
  | { ok: true; filename: string; contentType: EvidenceContentType; sizeBytes: number }
  | { ok: false; problem: EvidenceFileProblem };

/**
 * Checks a picked file before any request is made. The content type is the
 * browser's own when it is one evidence takes, else the extension's (Windows
 * often reports `.docx` with an empty type); the presigned PUT signs it.
 */
export function checkEvidenceFile(file: Pick<File, 'name' | 'type' | 'size'>): CheckedEvidenceFile {
  if (file.size === 0) {
    return { ok: false, problem: 'empty' };
  }
  if (file.size > MAX_EVIDENCE_BYTES) {
    return { ok: false, problem: 'too_large' };
  }
  const declared = evidenceContentTypeSchema.safeParse(file.type);
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = declared.success ? declared.data : BY_EXTENSION[extension];
  if (contentType === undefined) {
    return { ok: false, problem: 'unsupported_type' };
  }
  return { ok: true, filename: uploadFilename(file.name), contentType, sizeBytes: file.size };
}
