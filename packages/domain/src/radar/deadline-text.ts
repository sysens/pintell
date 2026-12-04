/**
 * The submission deadline as the notice's own text states it, in the
 * languages World Bank notices are written in (English, French, Spanish,
 * Portuguese, Russian). TenderRadar read English only and found no deadline
 * in any French, Spanish or Portuguese notice, so a non-English notice was
 * never compared. Returns the best-supported date with the clock and zone
 * printed next to it, and the verbatim sentence it came from.
 */
const MONTHS: Readonly<Record<string, number>> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8,
  september: 9, october: 10, november: 11, december: 12,
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8,
  septembre: 9, octobre: 10, novembre: 11, decembre: 12,
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  janeiro: 1, fevereiro: 2, marco: 3, maio: 5, junho: 6, julho: 7,
  setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6, июля: 7, августа: 8,
  сентября: 9, октября: 10, ноября: 11, декабря: 12,
}; // prettier-ignore

/** Printed spellings the regular expression must see; `fold` maps them back to the keys above. */
const ACCENTED = ['février', 'août', 'décembre', 'março'];
const MONTH_WORDS = [...Object.keys(MONTHS), ...ACCENTED].join('|');
/** OP00485412 prints "11 th January , 2027": a space may stand before the ordinal and the comma. */
const DAY = String.raw`(?<!\d)(\d{1,2})(?:\s?(?:st|nd|rd|th|er))?`;
const YEAR = String.raw`(20\d\d)`;
/** "December 10, 2026" · "10 December 2026" · "10 de diciembre de 2026" · "10 декабря 2026" · "10.12.2026" · "2026-12-10". */
const DATE_RE = new RegExp(
  [
    String.raw`\b(${MONTH_WORDS})\.?\s+${DAY}\s*,?\s+${YEAR}`,
    String.raw`${DAY}\s+(?:of\s+|de\s+)?(${MONTH_WORDS})\.?\s*,?\s+(?:de\s+|del\s+)?${YEAR}`,
    String.raw`${DAY}\.(\d{1,2})\.${YEAR}`,
    String.raw`${YEAR}-(\d{2})-(\d{2})(?!\d)`,
  ].join('|'),
  'giu',
);

// "Delivery" alone is a title word ("Supply, Delivery and Installation of …"): OP00485412 read its
// issue date as the deadline from it. Bids are "delivered", or there is a "delivery of bids".
const KEY_RE =
  /(deliver(?!y)|delivery of (?:bids|proposals|applications|expressions)|submi|deadline|on or before|at or before|no later than|not later than|closing date|must be received|received by|until|au plus tard|date limite|avant le|d[ée]pos|soumi|a m[aá]s tardar|fecha l[ií]mite|plazo|presentad|prazo|data limite|n[eе] позднее|срок|подач|представ|принима)/iu;
const NOT_RE =
  /(conference|meeting|webinar|clarification|published|dated|issued on|issue date|date of issue|signed|loan|credit|conf[ée]rence|r[ée]union|publi[ée]|dat[ée] du|date d'[ée]mission|conferencia|reuni[oó]n|publicad|fecha de emisi[oó]n|конференц|совещан|опубликован|разъяснен|дата выпуска)/iu;
const EXT_RE =
  /(extend|amend|revised|new deadline|postpone|corrigend|addend|prorog|report[ée]|pr[oó]rroga|ampl[ií]a|продл|перенос)/iu;

const TIME_RE =
  /(?<![\d.])(\d{1,2})\s*(?::|\.|h|-)\s*(\d{2})(?!\d)\s*(a\.?m\.?|p\.?m\.?)?|(?<!\d)(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)/iu;
const ZONE_RE =
  /\b(?:GMT|UTC)\s*[+-]\s*\d{1,2}(?::?\d{2})?\b|\b(?:GMT|UTC)\b|\(?\b(?:Tashkent|Dushanbe|Bishkek|Astana|Almaty|Nur-Sultan|Ashgabat|Baku|Tbilisi|Yerevan|Kyiv|Kiev|Chisinau|Kabul|Ulaanbaatar|Istanbul|Ankara|Washington|Manila|local)\s+(?:time|standard time)\)?|heure (?:locale|de \w+)|hora local|местно(?:е|му) времени?|по времени \w+/iu;

export interface TextDeadline {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  /** `HH:mm` when a clock is printed beside the date. */
  readonly time: string | null;
  /** The zone phrase as printed ("Tashkent time", "GMT+6"); null when none. */
  readonly zone: string | null;
  /** The verbatim stretch of text the date came from. */
  readonly quote: string;
  /** The date as printed, an exact substring of `quote`. */
  readonly printed: string;
}

function fold(word: string): string {
  return word.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

function isoDate(year: number, month: number, day: number): string | null {
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return `${String(year)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dateOf(match: RegExpExecArray): string | null {
  const g = match;
  if (g[1] !== undefined) {
    return isoDate(Number(g[3]), MONTHS[fold(g[1])] ?? 0, Number(g[2]));
  }
  if (g[4] !== undefined && g[5] !== undefined) {
    return isoDate(Number(g[6]), MONTHS[fold(g[5])] ?? 0, Number(g[4]));
  }
  if (g[7] !== undefined) {
    return isoDate(Number(g[9]), Number(g[8]), Number(g[7]));
  }
  return isoDate(Number(g[10]), Number(g[11]), Number(g[12]));
}

/** The printed clock as `HH:mm`, or null when the text near the date has none. */
export function clockIn(text: string): string | null {
  const match = TIME_RE.exec(text);
  if (match === null) {
    return null;
  }
  const meridiem = (match[3] ?? match[5] ?? '').replace(/\./g, '').toLowerCase();
  let hour = Number(match[1] ?? match[4]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  if (meridiem === 'pm' && hour < 12) {
    hour += 12;
  } else if (meridiem === 'am' && hour === 12) {
    hour = 0;
  }
  if (hour > 23 || minute > 59) {
    return null;
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Cuts a verbatim window at word boundaries so it never starts or ends mid-word. */
export function window(text: string, start: number, end: number): string {
  let from = Math.max(0, start);
  let to = Math.min(text.length, end);
  while (from > 0 && /\S/.test(text[from - 1] ?? '')) {
    from -= 1;
  }
  while (to < text.length && /\S/.test(text[to] ?? '')) {
    to += 1;
  }
  return text.slice(from, to).trim();
}

/** The deadline the text states, or null when no date sits in a submission context. */
export function textDeadline(raw: string): TextDeadline | null {
  const text = raw.replace(/\s+/g, ' ');
  let best: { deadline: TextDeadline; score: number } | null = null;
  for (const match of text.matchAll(DATE_RE)) {
    const date = dateOf(match);
    const at = match.index;
    if (date === null) {
      continue;
    }
    const before = text.slice(Math.max(0, at - 160), at);
    const after = text.slice(at + match[0].length, at + match[0].length + 80);
    let score = (KEY_RE.test(before.slice(-110)) ? 3 : 0) + (KEY_RE.test(before) ? 1 : 0);
    score -= NOT_RE.test(before.slice(-60)) ? 3 : 0;
    score += EXT_RE.test(before.slice(-140)) ? 2 : 0;
    if (score <= 0) {
      continue;
    }
    const time = clockIn(after.slice(0, 45)) ?? clockIn(before.slice(-45));
    const zone = ZONE_RE.exec(`${before.slice(-60)} ${match[0]} ${after}`)?.[0] ?? null;
    const quote = window(text, at - 100, at + match[0].length + 70);
    const deadline: TextDeadline = { date, time, zone, quote, printed: match[0] };
    // A higher score wins; on a tie the later date does ("extended from 23 to 9 December").
    if (
      best === null ||
      score > best.score ||
      (score === best.score && date > best.deadline.date)
    ) {
      best = { deadline, score };
    }
  }
  return best === null ? null : best.deadline;
}
