import type {
  EvaluationCriterion,
  EvaluationScheme,
  ExtractionProgress,
  LocalizedText,
  RequiredDocument,
  TenderScopeSummary,
} from '@pintell/contracts';

import type { StoredCriterion, StoredListItem, StoredSummary } from './summary.repository.js';

function fold(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
}

/**
 * The items of the newest run per owner — the public extraction, then this
 * organization's private one — in the document's own order, one per wording.
 * Runs accumulate rather than overwrite, so without this every re-extraction
 * would list each criterion again. Unverified quotes never reach a vendor.
 */
export function latestItems<Item extends StoredListItem>(items: readonly Item[]): Item[] {
  const shown = items.filter(
    (item) =>
      item.grounding === 'verified' && item.evidenceQuote.trim() !== '' && item.text.trim() !== '',
  );
  const newest = new Map<string | null, number>();
  for (const item of shown) {
    const at = item.runCreatedAt.getTime();
    newest.set(item.ownerOrganizationId, Math.max(newest.get(item.ownerOrganizationId) ?? at, at));
  }
  const ofNewestRun = shown
    .filter((item) => newest.get(item.ownerOrganizationId) === item.runCreatedAt.getTime())
    .sort(
      (left, right) =>
        Number(left.ownerOrganizationId !== null) - Number(right.ownerOrganizationId !== null) ||
        left.ordinal - right.ordinal,
    );
  const seen = new Set<string>();
  return ofNewestRun.filter((item) => {
    const key = fold(item.text);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function localized(summary: StoredSummary): LocalizedText {
  const or = (value: string | null): string =>
    value === null || value.trim() === '' ? summary.scopeSummary : value;
  return {
    en: summary.scopeSummary,
    uz: or(summary.scopeSummaryUz),
    ru: or(summary.scopeSummaryRu),
  };
}

/**
 * The lines of the bank's own evaluation table as criteria. The quote is the
 * line as the form prints it — heading, line, points — since there is no
 * document passage behind it.
 */
export function formCriteria(scheme: EvaluationScheme): EvaluationCriterion[] {
  return scheme.criteria.map((line) => {
    const score = line.maxPoints ?? line.weightPercent;
    const printed = [line.group, line.label].filter((part) => part !== null).join(' / ');
    return {
      criterion: line.label,
      weightPercent: line.weightPercent,
      maxPoints: line.maxPoints,
      part: line.part,
      group: line.group,
      passThreshold: line.passThreshold,
      evidenceRequired: line.evidenceRequired,
      origin: 'source_form',
      evidenceQuote: score === null ? printed : `${printed}: ${score}`,
      sourceDocumentId: null,
    };
  });
}

/**
 * `GET /v1/tenders/:id/summary`. A summary an operator rejected is withheld
 * (its status is still reported, so the page can say why nothing is shown).
 * Where the bank publishes its evaluation table, its lines are the criteria:
 * the form is the bank's own statement, extraction only a reading of it.
 */
export function toSummaryView(input: {
  readonly noticeId: string;
  readonly extraction: ExtractionProgress;
  readonly summary: StoredSummary | null;
  readonly criteria: readonly StoredCriterion[];
  readonly documents: readonly StoredListItem[];
  readonly formEvaluation: EvaluationScheme | null;
}): TenderScopeSummary {
  const { summary } = input;
  const rejected = summary?.reviewStatus === 'rejected';
  const fromForm = input.formEvaluation === null ? [] : formCriteria(input.formEvaluation);
  const evaluationCriteria: EvaluationCriterion[] =
    fromForm.length > 0
      ? fromForm
      : latestItems(input.criteria).map((item) => ({
          criterion: item.text,
          weightPercent: item.weightPercent,
          maxPoints: item.maxPoints,
          part: item.part,
          group: null,
          passThreshold: item.passThreshold,
          evidenceRequired: item.evidenceRequired,
          origin: 'extracted',
          evidenceQuote: item.evidenceQuote,
          sourceDocumentId: item.sourceDocumentId,
        }));
  const requiredDocuments: RequiredDocument[] = latestItems(input.documents).map((item) => ({
    name: item.text,
    evidenceQuote: item.evidenceQuote,
    sourceDocumentId: item.sourceDocumentId,
  }));
  return {
    noticeId: input.noticeId,
    state: input.extraction.state,
    scopeSummary: summary === null || rejected ? null : localized(summary),
    evaluationCriteria,
    requiredDocuments,
    extractionConfidence: summary?.extractionConfidence ?? null,
    reviewStatus: summary?.reviewStatus ?? null,
    generatedAt: summary?.updatedAt.toISOString() ?? null,
  };
}
