import {
  RATING_LEVELS,
  type IsrLoan,
  type IsrLoanDates,
  type IsrRating,
  type IsrReport,
  type RatingLevel,
} from './isr-types.js';

/**
 * Reads an Implementation Status and Results Report from the text the World
 * Bank publishes beside its PDF (`txturl`). Pages are separated by form
 * feeds; tables arrive as runs of cells, so rows are matched as sequences.
 * A row with a missing cell is skipped rather than read shifted.
 */
const RATING = `(${[...RATING_LEVELS].sort((a, b) => b.length - a.length).join('|')})`;
const LOAN_ID = String.raw`((?:IBRD|IDA|TF|COFN|IFAD|GEF|ESMAP|PHRD|CCRIF|MDTF)-?[A-Z0-9]{3,8})`;
const STATUS = String.raw`(Effective|Closed|Not Effective|Signed|Approved|Pending Signature|Disbursing|Fully Disbursed|Pending Effectiveness|Board Approved)`;
const AMOUNT = String.raw`(-?[\d,]+\.\d+)`;
const ISR_DATE = String.raw`(\d{2}-[A-Z][a-z]{2}-\d{4})`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Glyphs PDF fonts map to the private use area (bullets, ticks). */
const GLYPHS = /[\u{e000}-\u{f8ff}●•]/gu;

function flat(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** `12-Mar-2020` as `2020-03-12`; null for anything else. */
export function isrDate(value: string | undefined): string | null {
  const match = /^(\d{2})-([A-Z][a-z]{2})-(\d{4})$/.exec(value ?? '');
  const month = match === null ? -1 : MONTHS.indexOf(match[2] ?? '');
  if (match === null || month < 0) {
    return null;
  }
  return `${match[3] ?? ''}-${String(month + 1).padStart(2, '0')}-${match[1] ?? ''}`;
}

function amount(value: string | undefined): number {
  return Number((value ?? '').replace(/,/g, ''));
}

function pageOf(pages: readonly string[], needle: string): number | null {
  const wanted = flat(needle).slice(0, 60);
  const index = pages.findIndex((page) => flat(page).includes(wanted));
  return index < 0 ? null : index + 1;
}

function level(value: string | undefined): RatingLevel | null {
  return RATING_LEVELS.find((candidate) => candidate === value) ?? null;
}

function rating(text: string, pages: readonly string[], label: string): IsrRating | null {
  const match = new RegExp(`${label}\\s+${RATING}(?:\\s+${RATING})?`).exec(text);
  if (match === null) {
    return null;
  }
  const first = level(match[1]);
  const second = level(match[2]);
  if (first === null) {
    return null;
  }
  return {
    previous: second === null ? null : first,
    current: second ?? first,
    quote: match[0],
    page: pageOf(pages, match[0]),
  };
}

function loans(text: string, pages: readonly string[]): IsrLoan[] {
  const row = new RegExp(
    String.raw`${LOAN_ID}\s+${STATUS}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}(?:\s+${AMOUNT})?\s+([\d.]+)\s*%`,
    'g',
  );
  const found = new Map<string, IsrLoan>();
  for (const match of text.matchAll(row)) {
    const id = match[1] ?? '';
    if (found.has(id)) {
      continue;
    }
    found.set(id, {
      id,
      status: match[2] ?? '',
      original: amount(match[3]),
      revised: amount(match[4]),
      cancelled: amount(match[5]),
      disbursed: amount(match[6]),
      undisbursed: amount(match[7]),
      percent: Number(match[9]),
      quote: match[0],
      page: pageOf(pages, match[0]),
    });
  }
  return [...found.values()];
}

function loanDates(text: string, pages: readonly string[]): IsrLoanDates[] {
  const row = new RegExp(
    String.raw`${LOAN_ID}\s+${STATUS}\s+${ISR_DATE}\s+${ISR_DATE}\s+${ISR_DATE}\s+${ISR_DATE}\s+${ISR_DATE}`,
    'g',
  );
  const found = new Map<string, IsrLoanDates>();
  for (const match of text.matchAll(row)) {
    const id = match[1] ?? '';
    const approval = isrDate(match[3]);
    const signing = isrDate(match[4]);
    const effectiveness = isrDate(match[5]);
    const originalClosing = isrDate(match[6]);
    const revisedClosing = isrDate(match[7]);
    if (
      found.has(id) ||
      approval === null ||
      signing === null ||
      effectiveness === null ||
      originalClosing === null ||
      revisedClosing === null
    ) {
      continue;
    }
    found.set(id, {
      id,
      status: match[2] ?? '',
      approval,
      signing,
      effectiveness,
      originalClosing,
      revisedClosing,
      quote: match[0],
      page: pageOf(pages, match[0]),
    });
  }
  return [...found.values()];
}

function teamLeaders(text: string): { names: string[]; quote: string | null } {
  const match =
    /Team Leader(?:\(s\))?:\s*([^;—|]+?)\s*(?:;\s*Co-Team Leader\(s\):\s*([^—|]+?))?\s*(?=Implementing Agenc|—|\||\d\. OBJECTIVE|$)/.exec(
      text,
    );
  if (match === null) {
    return { names: [], quote: null };
  }
  const names = [match[1] ?? '', ...(match[2] ?? '').split(/,|;| and /)]
    .map((name) => name.trim())
    .filter((name) => name.length > 2);
  return { names, quote: match[0].trim() };
}

/** Null when the text is not an ISR at all (a wrong document type upstream). */
export function parseIsr(
  raw: string,
  source: { readonly documentId: string; readonly url: string | null },
): IsrReport | null {
  const cleaned = raw.replace(GLYPHS, ' ');
  const text = flat(cleaned);
  if (!text.includes('Implementation Status') || !text.includes('Results Report')) {
    return null;
  }
  const pages = cleaned.split('\f');
  const sequence = /Seq\.? No:?\s*(\d+)/.exec(text)?.[1];
  const leaders = teamLeaders(text);
  return {
    documentId: source.documentId,
    url: source.url,
    sequence: sequence === undefined ? null : Number(sequence),
    archivedOn: isrDate(/Archived on (\d{2}-[A-Z][a-z]{2}-\d{4})/.exec(text)?.[1]),
    pdo: rating(text, pages, 'Progress towards achievement of PDO'),
    implementation: rating(text, pages, String.raw`Overall Implementation Progress \(IP\)`),
    loans: loans(text, pages),
    loanDates: loanDates(text, pages),
    restructurings: [
      ...text.matchAll(/Restructuring Level \d Approved on (\d{2}-[A-Z][a-z]{2}-\d{4})/g),
    ]
      .flatMap((match) => isrDate(match[1]) ?? [])
      .sort(),
    teamLeaders: leaders.names,
    teamLeaderQuote: leaders.quote,
  };
}
