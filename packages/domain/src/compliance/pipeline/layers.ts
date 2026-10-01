import {
  type DocumentKind,
  EXTRACTION_LAYERS,
  type ExtractionLayer,
  type RequirementSection,
} from '@pintell/contracts';

/**
 * Which layers run, and in what order.
 *
 * Cheapest first, and only for what is missing (legacy D6): L1 costs nothing
 * and answers roughly a quarter of the corpus, so L2 must never be billed for
 * those notices' turnover figures a second time. The order is also the order
 * layer labels are written into a run, so the ablation groups by a string that
 * means one thing.
 */
export const LAYER_ORDER: readonly ExtractionLayer[] = EXTRACTION_LAYERS;

export type LayerSelection =
  | { readonly ok: true; readonly layers: readonly ExtractionLayer[] }
  | { readonly ok: false; readonly unknown: readonly string[] };

/**
 * A requested layer set in canonical order. Order is imposed, not respected:
 * "L2,L1" billing L2 for what L1 finds free is never what was meant, and two
 * runs of one layer set must compare in the ablation. An unknown label is
 * refused rather than ignored — silently running a different set would
 * corrupt the grouping.
 */
export function normaliseLayers(requested: string | readonly string[]): LayerSelection {
  const labels = (typeof requested === 'string' ? requested.split(',') : requested)
    .map((label) => label.trim().toUpperCase())
    .filter((label) => label !== '');
  const known = new Set<string>(LAYER_ORDER);
  const unknown = [...new Set(labels.filter((label) => !known.has(label)))].sort();
  if (unknown.length > 0) {
    return { ok: false, unknown };
  }
  return { ok: true, layers: LAYER_ORDER.filter((layer) => labels.includes(layer)) };
}

/** The label a run records: "L1,L2". */
export function layerLabel(layers: readonly ExtractionLayer[]): string {
  return LAYER_ORDER.filter((layer) => layers.includes(layer)).join(',');
}

/**
 * The deepest layer set a deployment can pay for: L1 alone without a model
 * key — safe to schedule over the whole corpus — and the full stack with one.
 */
export function defaultLayers(modelAvailable: boolean): readonly ExtractionLayer[] {
  return modelAvailable ? LAYER_ORDER : ['L1'];
}

/**
 * Documents L3 reads for one notice. Bidding documents run to hundreds of
 * pages and a notice can link a dozen; without a cap one notice could spend a
 * day's budget. The most specific kinds are read first, so the cap cuts off
 * the least likely documents rather than an arbitrary set.
 */
export const L3_MAX_DOCUMENTS = 3;

/**
 * Whether a request for proposals reads as part of the ToR for compliance
 * (`RFP_IN_TOR_COMPLIANCE`, on unless an operator turns it off).
 */
export interface ComplianceDocumentRules {
  readonly rfpInTor: boolean;
}

export const DEFAULT_COMPLIANCE_RULES: ComplianceDocumentRules = { rfpInTor: true };

/**
 * Terms of Reference and bidding documents carry the Section III qualification
 * matrix, and with `rfpInTor` an RFP section counts as ToR. A proposal
 * template is a form and a reference link a cited web page, read last. The one
 * ranking both document selection and extraction order by.
 */
const DOCUMENT_PRIORITY: Readonly<Record<Exclude<DocumentKind, 'rfp_section'>, number>> = {
  tor: 0,
  bidding: 1,
  notice: 2,
  project_doc: 2,
  other: 3,
  esrs: 4,
  proposal_template: 5,
  reference_link: 5,
};

/** A document's reading rank for compliance, most relevant first; null when it is not read. */
export function complianceDocumentRank(
  kind: DocumentKind,
  rules: ComplianceDocumentRules,
): number | null {
  if (kind === 'rfp_section') {
    return rules.rfpInTor ? DOCUMENT_PRIORITY.tor : null;
  }
  return DOCUMENT_PRIORITY[kind];
}

/**
 * Where a requirement belongs on the compliance page: the notice (its body,
 * `null`, or a notice document such as the EOI) or the ToR and the documents
 * read with it.
 */
export function requirementSection(kind: DocumentKind | null): RequirementSection {
  return kind === null || kind === 'notice' ? 'notice' : 'tor';
}

/** Whether a held document is the ToR itself: the ToR, bidding documents, or an RFP section read as ToR. */
export function isTermsDocument(kind: DocumentKind, rules: ComplianceDocumentRules): boolean {
  return kind === 'tor' || kind === 'bidding' || (kind === 'rfp_section' && rules.rfpInTor);
}

/** Most relevant kind first, then by URL so the order is stable between runs; unread kinds left out. */
export function orderDocuments<D extends { readonly kind: DocumentKind; readonly url: string }>(
  documents: readonly D[],
  rules: ComplianceDocumentRules = DEFAULT_COMPLIANCE_RULES,
): D[] {
  const ranked = documents.flatMap((document) => {
    const rank = complianceDocumentRank(document.kind, rules);
    return rank === null ? [] : [{ document, rank }];
  });
  return ranked
    .sort((left, right) => {
      const byKind = left.rank - right.rank;
      if (byKind !== 0) {
        return byKind;
      }
      if (left.document.url === right.document.url) {
        return 0;
      }
      return left.document.url < right.document.url ? -1 : 1;
    })
    .map((entry) => entry.document);
}
