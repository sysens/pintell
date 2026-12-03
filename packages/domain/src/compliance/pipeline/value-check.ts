import type { ExpressionNode, RequirementDraft } from '@pintell/contracts';

import { canonical } from '../../text/canonical.js';
import { ungroundedNumbers } from '../value-grounding.js';
import { PeriodLines } from './period-lines.js';

/** The characters of a quote's start that find its line, as `period-lines.ts` finds it. */
const QUOTE_START = 60;

/** A table row as `canonicalLines` keeps it: its cells joined by this. */
const CELL = ' | ';

/** The fewest cells side by side, joined as the row joins them, that hold `whole` (canonical). */
function cellsHolding(cells: readonly string[], whole: string): string | null {
  for (let width = 1; width <= cells.length; width += 1) {
    for (let first = 0; first + width <= cells.length; first += 1) {
      const span = cells.slice(first, first + width).join(CELL);
      if (canonical(span).includes(whole)) {
        return span;
      }
    }
  }
  return null;
}

/** A tree of several parts, such as one branch per lot. */
function composite(expression: ExpressionNode): boolean {
  return (expression.kind === 'any' || expression.kind === 'all') && expression.children.length > 1;
}

/**
 * The numbers of a requirement's tree checked against its quote
 * (`ungroundedNumbers`), with the period line of its table (`period-lines.ts`).
 *
 * A tree of several parts may come with the quote of one part. EBRD-46863246's
 * row 3.1 states, in one cell, "Lot No.1: … at least of 13,000.00 Euros … Lot
 * No.2: … at least of 10,000.00 Euros", and the reading quoted Lot No.1 only,
 * so its Lot 2 branch stood unstated (`value_mismatch`). Such a quote widens to
 * the table cell, or the line, it comes from when that cell states every
 * number; the row keeps the wider quote. A tree of one part is never widened.
 */
export class ValueCheck {
  readonly #periods: PeriodLines;
  readonly #lines = new Map<string, readonly string[]>();

  constructor(
    private readonly texts: ReadonlyMap<string, string>,
    private readonly referenceYear: number | null,
  ) {
    this.#periods = new PeriodLines(texts);
  }

  check(
    draft: RequirementDraft,
    documentId: string | null,
  ): { draft: RequirementDraft; missing: number[] } {
    const period = this.#periods.of(documentId, draft.evidenceQuote);
    const missing = ungroundedNumbers(
      draft.expression,
      draft.evidenceQuote,
      this.referenceYear,
      period,
    );
    if (missing.length === 0 || !composite(draft.expression)) {
      return { draft, missing };
    }
    const cell = this.cellOf(documentId, draft.evidenceQuote);
    if (cell === null) {
      return { draft, missing };
    }
    const wider = ungroundedNumbers(draft.expression, cell, this.referenceYear, period);
    return wider.length === 0
      ? { draft: { ...draft, evidenceQuote: cell }, missing: wider }
      : { draft, missing };
  }

  /**
   * The cells of document `documentId` the quote runs over, whole: one cell, or
   * the fewest side by side when the quote crosses a cell's edge (the 2026-12-03
   * re-read of EBRD-46863246 quoted "3.1 Specific Experience | A Participant …
   * Lot No.1: …"). Null when no line holds the quote, or the cells add nothing.
   */
  private cellOf(documentId: string | null, quote: string): string | null {
    const lines = documentId === null ? undefined : this.linesOf(documentId);
    const whole = canonical(quote);
    const start = whole.slice(0, QUOTE_START);
    if (lines === undefined || start === '') {
      return null;
    }
    for (const line of lines) {
      if (!canonical(line).includes(start)) {
        continue;
      }
      const text = cellsHolding(line.split(CELL), whole)?.trim() ?? '';
      return canonical(text).length > whole.length ? text : null;
    }
    return null;
  }

  private linesOf(documentId: string): readonly string[] | undefined {
    const cached = this.#lines.get(documentId);
    if (cached !== undefined) {
      return cached;
    }
    const text = this.texts.get(documentId);
    if (text === undefined) {
      return undefined;
    }
    const lines = text.split('\n');
    this.#lines.set(documentId, lines);
    return lines;
  }
}
