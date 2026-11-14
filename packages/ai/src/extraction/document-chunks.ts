import { type Span, sentenceSpans } from './sentences.js';

/**
 * Above this a "sentence" is not one — it is a run of text whose boundaries
 * the parser lost (HTML documents in the mirror have a median of four
 * "sentences" for eleven thousand characters). Such a unit is split further.
 */
export const MAX_UNIT_CHARS = 1200;

const WORD = String.raw`[\p{L}\p{N}_]`;
const BOUNDARY = `(?:(?<=${WORD})(?!${WORD})|(?<!${WORD})(?=${WORD}))`;

/**
 * Compiles a pattern written with Python's Unicode-aware `\b` and `\w`. In a
 * JavaScript regular expression both are ASCII-only even with the `u` flag, so
 * a literal port would never match `\d{1,2} лет\b` or `опыт\w*` — the Russian
 * half of every family would silently do nothing.
 */
function unicodePattern(source: string): RegExp {
  return new RegExp(
    source.replaceAll(String.raw`\b`, BOUNDARY).replaceAll(String.raw`\w`, WORD),
    'iu',
  );
}

/**
 * Marker families, not a bag of words: a chunk scores one point per distinct
 * family it matches, so a page repeating "experience" forty times scores one,
 * while a paragraph pairing a threshold with a credential scores two. Chosen
 * against the 276 readable TOR in the mirror. Each family carries its Russian
 * form because, with English alone, 19 of 20 Cyrillic TOR selected nothing.
 */
export const MARKER_FAMILIES: readonly (readonly [string, RegExp])[] = [
  ['qualification', unicodePattern(String.raw`qualificat|квалификац`)],
  [
    'eligibility',
    unicodePattern(String.raw`eligib|критери\w*\s+отбора|соответстви\w+\s+требовани`),
  ],
  [
    'threshold',
    unicodePattern(
      String.raw`\bat least\b|\bminimum\b|\bnot? less than\b|\bno fewer than\b|не\s+менее|как\s+минимум|не\s+ниже`,
    ),
  ],
  [
    'experience_years',
    unicodePattern(
      String.raw`\b\d{1,2}\+?\s*(?:\(\d{1,2}\)\s*)?years?\b|years?\s+of\s+(?:\w+\s+){0,2}experience|\b\d{1,2}\s*(?:лет|год[аеу]?)\b|опыт\w*\s+работы|стаж\w*`,
    ),
  ],
  [
    'obligation',
    unicodePattern(
      String.raw`\b(?:shall|should|must)\s+(?:have|hold|possess|demonstrate|provide)\b|\brequirements?\b|долж\w+\s+(?:иметь|обладать|располагать|владеть)|требовани\w+`,
    ),
  ],
  [
    'key_experts',
    unicodePattern(
      String.raw`key\s+experts?|key\s+staff|team\s+leader|proposed\s+(?:staff|personnel|experts?)|ключев\w+\s+эксперт|руководител\w+\s+групп|состав\w*\s+специалист`,
    ),
  ],
  [
    'education',
    unicodePattern(
      String.raw`(?:master|bachelor|university|advanced|postgraduate)'?s?\s+degree|\bph\.?\s?d\b|\bm\.?sc\b|\bb\.?sc\b|высш\w+\s+образовани|степен\w+\s+(?:магистра|бакалавра)|диплом\w*`,
    ),
  ],
  [
    'financial',
    unicodePattern(
      String.raw`turnover|liquid assets|financial (?:capacity|standing|capability)|audited (?:financial|accounts)|net worth|годов\w+\s+оборот|финансов\w+\s+(?:состояни|устойчивост|отчетност)`,
    ),
  ],
  [
    'credential',
    unicodePattern(
      String.raw`\biso\s*\d|certificat|accredit|licen[cs]e|registration\s+(?:with|as)|сертифика\w*|лицензи\w*|аккредит\w*`,
    ),
  ],
  ['shortlist', unicodePattern(String.raw`short-?list|(?:корот|крат)к\w+\s+список`)],
  [
    // A Data Sheet's evaluation block ("Position K-1: Team Leader … 30"): the only
    // place a Request for Proposals states what each key expert's CV can earn.
    'position_points',
    unicodePattern(String.raw`(?:position|должност\w*)\s+[kк]-?\s?\d+\s*:`),
  ],
  [
    // A staffing table's inputs: where the Terms of Reference list the team.
    'staff_input',
    unicodePattern(String.raw`(?:staff|person|man)[-\s]?months?|человеко[-\s]?месяц\w*`),
  ],
];

/**
 * Chunks read whatever their score ranks: each kind marks the one place a long
 * document states its key experts. A 150-page Request for Proposals is two
 * thirds template (instructions, forms, contract conditions) that matches as
 * many families as the parts that matter, and the sample RFPs lost them to
 * it: of sixty-four chunks six were read and none was the Data Sheet; of
 * seventy-one, one of the four that state the experts' requirements.
 *
 * - `points`: the Data Sheet's evaluation block.
 * - `staffing`: a degree and a number of years side by side, which is how
 *   Terms of Reference state a position and how template text never reads.
 */
export const CHUNK_ANCHORS = {
  points: (markers: readonly string[]) => markers.includes('position_points'),
  staffing: (markers: readonly string[]) =>
    markers.includes('education') && markers.includes('experience_years'),
} as const;
export type ChunkAnchor = keyof typeof CHUNK_ANCHORS;

/**
 * Boundaries inside an over-long unit that a real sentence does not cross: a
 * clause-ending semicolon or colon, a bullet, a lettered sub-item, a numbered
 * clause like "3.2". The hyphen is a bullet because the PDF parser renders
 * every bullet glyph as "- "; requiring a following capital keeps it off
 * "Dushanbe -2" and off date ranges.
 */
const SOFT_BOUNDARY =
  /(?<=[;:])\s+|\s+(?=[-–—•▪·o]\s+\p{Lu})|\s+(?=\(?\p{Ll}\)\s+\p{Lu})|\s+(?=\d{1,2}(?:\.\d{1,2})+\s+\p{Lu})/gu;

/**
 * The atoms a chunk is built from: sentences, except where the source had none
 * to give. Offsets, so a chunk is a literal slice of the document and "verified
 * against the chunk" means "verified against the document" by construction.
 */
export function documentUnits(text: string, maxUnitChars = MAX_UNIT_CHARS): Span[] {
  const units: Span[] = [];
  for (const span of sentenceSpans(text)) {
    if (span.end - span.start <= maxUnitChars) {
      units.push(span);
    } else {
      units.push(...splitOversized(text, span, maxUnitChars));
    }
  }
  return units;
}

function splitOversized(text: string, span: Span, maxUnitChars: number): Span[] {
  const unit = text.slice(span.start, span.end);
  const cuts = new Set<number>([0, unit.length]);
  for (const match of unit.matchAll(SOFT_BOUNDARY)) {
    cuts.add(match.index + match[0].length);
  }
  const ordered = [...cuts].sort((a, b) => a - b);
  const pieces: Span[] = [];
  for (let at = 0; at + 1 < ordered.length; at += 1) {
    let left = ordered[at] ?? 0;
    const right = ordered[at + 1] ?? unit.length;
    while (right - left > maxUnitChars) {
      // Last resort: the last space before the limit, so no word is broken.
      // Minified CSS has no space at all; the limit is then taken as is.
      let cut = unit.lastIndexOf(' ', left + maxUnitChars - 1);
      if (cut <= left) {
        cut = left + maxUnitChars;
      }
      pieces.push({ start: span.start + left, end: span.start + cut });
      left = cut;
    }
    if (right > left) {
      pieces.push({ start: span.start + left, end: span.start + right });
    }
  }
  return pieces;
}

export interface DocumentChunk {
  /** 1-based position in document order; reaches the reader as "chunk 3/7". */
  index: number;
  total: number;
  start: number;
  end: number;
  text: string;
  /** Distinct marker families matched; the selection score is their count. */
  markers: string[];
}

export interface ChunkingOptions {
  chunkChars: number;
  overlapUnits: number;
}

/**
 * Overlapping runs of whole units, each a literal slice of `text`. Two units
 * of overlap by default because a requirement is regularly stated across a
 * heading and the sentence under it. An overlap that leaves no room for the
 * unit forcing the break is shrunk rather than allowed to re-emit the same
 * window forever.
 */
export function chunkDocument(
  text: string,
  units: readonly Span[],
  options: ChunkingOptions,
): DocumentChunk[] {
  const windows: Span[][] = [];
  let current: Span[] = [];
  let index = 0;
  while (index < units.length) {
    const unit = units[index];
    if (unit === undefined) {
      break;
    }
    const first = current[0];
    if (first !== undefined && unit.end - first.start > options.chunkChars) {
      windows.push(current);
      const back = Math.min(options.overlapUnits, current.length - 1);
      let tail = back > 0 ? current.slice(current.length - back) : [];
      while (tail[0] !== undefined && unit.end - tail[0].start > options.chunkChars) {
        tail = tail.slice(1);
      }
      current = tail;
      continue;
    }
    current.push(unit);
    index += 1;
  }
  if (current.length > 0) {
    windows.push(current);
  }
  return windows.map((window, position) => {
    const start = window[0]?.start ?? 0;
    const end = window[window.length - 1]?.end ?? start;
    return {
      index: position + 1,
      total: windows.length,
      start,
      end,
      text: text.slice(start, end),
      markers: markersIn(text.slice(start, end)),
    };
  });
}

export function markersIn(text: string): string[] {
  return MARKER_FAMILIES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

/**
 * The chunks worth a request, in document order. What is not selected cannot
 * be quoted, so two softenings of the threshold: a document that reaches it
 * nowhere falls back to score 1 (a short TOR states its whole qualification in
 * one line), and ties go to the earlier chunk. Anchor chunks (`CHUNK_ANCHORS`)
 * are read besides, outside the cap, each kind up to its own limit and in
 * document order.
 */
export function selectChunks(
  chunks: readonly DocumentChunk[],
  options: {
    maxChunks: number;
    minScore: number;
    anchors?: Partial<Record<ChunkAnchor, number>>;
  },
): DocumentChunk[] {
  const anchored = new Set<number>();
  for (const [kind, limit] of Object.entries(options.anchors ?? {})) {
    const holds = CHUNK_ANCHORS[kind as ChunkAnchor];
    chunks
      .filter((chunk) => !anchored.has(chunk.index) && holds(chunk.markers))
      .slice(0, limit)
      .forEach((chunk) => anchored.add(chunk.index));
  }
  const anchors = chunks.filter((chunk) => anchored.has(chunk.index));
  const rest = chunks.filter((chunk) => !anchored.has(chunk.index));
  let ranked = rest.filter((chunk) => chunk.markers.length >= options.minScore);
  if (ranked.length === 0 && anchors.length === 0 && options.minScore > 1) {
    ranked = rest.filter((chunk) => chunk.markers.length >= 1);
  }
  const scored = ranked
    .sort((a, b) => b.markers.length - a.markers.length || a.index - b.index)
    .slice(0, options.maxChunks);
  return [...anchors, ...scored].sort((a, b) => a.index - b.index);
}
