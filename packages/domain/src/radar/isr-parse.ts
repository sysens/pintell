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
/**
 * The 2010–2015 template ("Implementation Status & Results", "Seq.No",
 * "Archive Date", "Disbursements (in Millions)" with a currency column).
 * Its own rules apply only to it, so a current report reads as before.
 */
const OLD_TEMPLATE = /Report No:\s*ISR\d+.{0,300}?Implementation Status & Results/;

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

/** The older template prints the ratings under the column heads, before the PDO label. */
function ratingAboveLabel(text: string, pages: readonly string[], label: string): IsrRating | null {
  const match = new RegExp(
    String.raw`Previous Rating\s+Current Rating\s+${RATING}\s+${RATING}\s+(?:Public Disclosure Copy\s+)?${label}`,
  ).exec(text);
  const previous = level(match?.[1]);
  const current = level(match?.[2]);
  if (match === null || previous === null || current === null) {
    return null;
  }
  return { previous, current, quote: match[0], page: pageOf(pages, match[0]) };
}

function loans(text: string, pages: readonly string[], old: boolean): IsrLoan[] {
  const row = new RegExp(
    String.raw`${LOAN_ID}\s+${STATUS}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}(?:\s+${AMOUNT})?\s+([\d.]+)\s*%`,
    'g',
  );
  // Older rows: a currency before the amounts, no column for historical disbursement, no "%".
  const oldRow = new RegExp(
    String.raw`${LOAN_ID}\s+${STATUS}\s+([A-Z]{3})\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+${AMOUNT}\s+(\d+\.\d+)(?!\s*%)`,
    'g',
  );
  const found = new Map<string, IsrLoan>();
  const add = (match: RegExpMatchArray, first: number, currency: string | null): void => {
    const id = match[1] ?? '';
    if (found.has(id)) {
      return;
    }
    found.set(id, {
      id,
      status: match[2] ?? '',
      ...(currency === null ? {} : { currency }),
      original: amount(match[first]),
      revised: amount(match[first + 1]),
      cancelled: amount(match[first + 2]),
      disbursed: amount(match[first + 3]),
      undisbursed: amount(match[first + 4]),
      percent: Number(match[currency === null ? first + 6 : first + 5]),
      quote: match[0],
      page: pageOf(pages, match[0]),
    });
  };
  for (const match of text.matchAll(row)) {
    add(match, 3, null);
  }
  for (const match of old ? text.matchAll(oldRow) : []) {
    add(match, 4, match[3] ?? 'USD');
  }
  return [...found.values()];
}

/** Current reports list "Restructuring Level 2 Approved on …"; older ones a history line. */
function restructurings(text: string, old: boolean): string[] {
  const dates = (pattern: RegExp, within: string): string[] =>
    [...within.matchAll(pattern)].flatMap((match) => isrDate(match[1]) ?? []).sort();
  const current = dates(/Restructuring Level \d Approved on (\d{2}-[A-Z][a-z]{2}-\d{4})/g, text);
  if (current.length > 0 || !old) {
    return current;
  }
  const history = /Restructuring History (.*?)(?:Related Projects|$)/.exec(text)?.[1] ?? '';
  return dates(/(?:Approved|Decision) on (\d{2}-[A-Z][a-z]{2}-\d{4})/g, history);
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
  const old = OLD_TEMPLATE.test(text);
  if (!old && (!text.includes('Implementation Status') || !text.includes('Results Report'))) {
    return null;
  }
  const pages = cleaned.split('\f');
  const sequence = /Seq\.?\s*No:?\s*(\d+)/.exec(text)?.[1];
  const archived =
    /Archived on (\d{2}-[A-Z][a-z]{2}-\d{4})/.exec(text) ??
    (old ? /Archive Date:\s*(\d{2}-[A-Z][a-z]{2}-\d{4})/.exec(text) : null);
  const pdoLabel = 'Progress towards achievement of PDO';
  const leaders = teamLeaders(text);
  return {
    documentId: source.documentId,
    url: source.url,
    sequence: sequence === undefined ? null : Number(sequence),
    archivedOn: isrDate(archived?.[1]),
    pdo: rating(text, pages, pdoLabel) ?? (old ? ratingAboveLabel(text, pages, pdoLabel) : null),
    implementation: rating(text, pages, String.raw`Overall Implementation Progress \(IP\)`),
    loans: loans(text, pages, old),
    loanDates: loanDates(text, pages),
    restructurings: restructurings(text, old),
    teamLeaders: leaders.names,
    teamLeaderQuote: leaders.quote,
  };
}
