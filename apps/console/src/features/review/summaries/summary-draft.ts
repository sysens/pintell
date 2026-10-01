import type { ReviewSummaryInput } from '@pintell/api-client';
import type { ConsoleSummaryDetail } from '@pintell/contracts';

/** What the operator is editing: the three summaries and each row's wording. */
export interface SummaryDraft {
  readonly en: string;
  readonly uz: string;
  readonly ru: string;
  /** Criterion text and weight as typed (the weight stays text until it is saved). */
  readonly criteria: Readonly<Record<string, { criterion: string; weight: string }>>;
  readonly documents: Readonly<Record<string, string>>;
}

export function draftOf(detail: ConsoleSummaryDetail): SummaryDraft {
  return {
    en: detail.scopeSummary.en,
    uz: detail.scopeSummary.uz ?? '',
    ru: detail.scopeSummary.ru ?? '',
    criteria: Object.fromEntries(
      detail.criteria.map((row) => [
        row.id,
        {
          criterion: row.criterion,
          weight: row.weightPercent === null ? '' : String(row.weightPercent),
        },
      ]),
    ),
    documents: Object.fromEntries(detail.documents.map((row) => [row.id, row.name])),
  };
}

/** A weight as the API takes it: empty is "no weight", anything else a number in 0–100. */
export function parseWeight(text: string): number | null | undefined {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
}

export type DraftProblem = 'emptySummary' | 'emptyRow' | 'badWeight';

/** Why the draft cannot be saved as a correction, or null when it can. */
export function draftProblem(draft: SummaryDraft): DraftProblem | null {
  if ([draft.en, draft.uz, draft.ru].some((text) => text.trim() === '')) {
    return 'emptySummary';
  }
  const criteria = Object.values(draft.criteria);
  if (
    criteria.some((row) => row.criterion.trim() === '') ||
    Object.values(draft.documents).some((name) => name.trim() === '')
  ) {
    return 'emptyRow';
  }
  return criteria.some((row) => parseWeight(row.weight) === undefined) ? 'badWeight' : null;
}

/**
 * The approval body for a draft: only what the operator changed goes in as a correction,
 * so approving an untouched reading sends a plain decision.
 */
export function approvalBody(
  detail: ConsoleSummaryDetail,
  draft: SummaryDraft,
): ReviewSummaryInput {
  const text = { en: draft.en.trim(), uz: draft.uz.trim(), ru: draft.ru.trim() };
  const summaryChanged =
    text.en !== detail.scopeSummary.en ||
    text.uz !== (detail.scopeSummary.uz ?? '') ||
    text.ru !== (detail.scopeSummary.ru ?? '');
  const criteria = detail.criteria.flatMap((row) => {
    const edited = draft.criteria[row.id];
    if (edited === undefined) {
      return [];
    }
    const criterion = edited.criterion.trim();
    const weightPercent = parseWeight(edited.weight);
    if (weightPercent === undefined) {
      return [];
    }
    return criterion === row.criterion && weightPercent === row.weightPercent
      ? []
      : [{ id: row.id, criterion, weightPercent }];
  });
  const documents = detail.documents.flatMap((row) => {
    const name = (draft.documents[row.id] ?? row.name).trim();
    return name === row.name ? [] : [{ id: row.id, name }];
  });
  return {
    decision: 'approved',
    ...(summaryChanged ? { scopeSummary: text } : {}),
    ...(criteria.length > 0 ? { criteria } : {}),
    ...(documents.length > 0 ? { documents } : {}),
  };
}

/** Whether the approval carries any correction. */
export function isCorrection(body: ReviewSummaryInput): boolean {
  return (
    body.scopeSummary !== undefined || body.criteria !== undefined || body.documents !== undefined
  );
}
