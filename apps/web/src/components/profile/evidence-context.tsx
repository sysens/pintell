'use client';

import type { EvidenceDocument } from '@pintell/contracts';
import { createContext, useContext } from 'react';

/**
 * The organization's evidence documents, for the pickers deep inside the
 * form (a scalar's evidence, a record's `evidence_ids`). The editor provides
 * the list it keeps current; outside it the list is empty.
 */
const EvidenceDocumentsContext = createContext<readonly EvidenceDocument[]>([]);

export const EvidenceDocumentsProvider = EvidenceDocumentsContext.Provider;

export function useEvidenceDocuments(): readonly EvidenceDocument[] {
  return useContext(EvidenceDocumentsContext);
}
