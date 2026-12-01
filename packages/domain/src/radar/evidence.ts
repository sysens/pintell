import type { RadarEvidence, RadarEvidenceKind } from '@pintell/contracts';

import type { RadarNotice } from './inputs.js';

const MAX_QUOTE = 1200;

/** Highlights are kept only where they are exact substrings of the quote: never guessed. */
function present(quote: string, highlights: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const highlight of highlights) {
    const value = (highlight ?? '').trim();
    if (value.length >= 2 && quote.includes(value) && !seen.has(value)) {
      seen.add(value);
      kept.push(value);
    }
  }
  return kept.slice(0, 12);
}

export function evidence(
  kind: RadarEvidenceKind,
  quote: string,
  options: {
    readonly highlights?: readonly (string | null | undefined)[];
    readonly noticeId?: string | null;
    readonly url?: string | null;
    readonly locator?: string | null;
    readonly page?: number | null;
  } = {},
): RadarEvidence {
  const text = quote.length > MAX_QUOTE ? quote.slice(0, MAX_QUOTE) : quote;
  return {
    kind,
    quote: text,
    highlights: present(text, options.highlights ?? []),
    noticeId: options.noticeId ?? null,
    url: options.url ?? null,
    locator: options.locator ?? null,
    page: options.page ?? null,
  };
}

/** A stretch of the notice's own text. */
export function noticeText(
  notice: RadarNotice,
  quote: string,
  highlights: readonly (string | null | undefined)[],
  locator: string | null = null,
): RadarEvidence {
  return evidence('notice_text', quote, {
    highlights,
    noticeId: notice.id,
    url: notice.url,
    locator,
  });
}

/**
 * The notice's published fields, shown as `name: value` so a reader sees they
 * are the bank's structured data and not a sentence of the notice.
 */
export function noticeFields(
  notice: RadarNotice,
  fields: Readonly<Record<string, string | null>>,
  highlights: readonly (string | null | undefined)[] = [],
): RadarEvidence {
  const quote = Object.entries(fields)
    .map(([name, value]) => `${name}: ${value ?? '—'}`)
    .join('; ');
  return evidence('notice_fields', quote, { highlights, noticeId: notice.id, url: notice.url });
}
