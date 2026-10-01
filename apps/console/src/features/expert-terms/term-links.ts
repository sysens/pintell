import type { TermKind } from '@pintell/contracts';

import type { VocabularyFacet } from '@/features/experts/directory-params';

/**
 * The directory filter a vocabulary value opens. The `organization` vocabulary also backs
 * company, institution and issuer; its link filters on membership.
 */
export const TERM_FILTER = {
  job: 'job',
  skill: 'skill',
  language: 'language',
  organization: 'organization',
  region: 'region',
  certificate: 'certificate',
} as const satisfies Readonly<Record<TermKind, VocabularyFacet>>;

export function directoryHref(kind: TermKind, id: string): string {
  return `/experts?${new URLSearchParams({ [TERM_FILTER[kind]]: id }).toString()}`;
}
