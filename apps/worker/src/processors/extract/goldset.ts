import { type DocumentKind, documentKindSchema } from '@pintell/contracts';

/**
 * The evaluation gold set (`evaluation/goldset/*.txt`, L-67), read exactly as
 * `evaluation/README.md` specifies: line 1 `# <id> — <country> — <type>`,
 * `## E'LON MATNI` then the published body, then document sections, each a
 * rule of `=` followed by `## YUKLANGAN HUJJAT (<kind>, <n> belgi)` and
 * `manba: <url>`. Document text may itself hold lines starting with `#`, so
 * sections are split on the rule and the header together, never on `#` alone.
 */

export interface GoldsetDocument {
  readonly kind: DocumentKind;
  readonly url: string;
  readonly text: string;
}

export interface GoldsetNotice {
  /** The file name up to the first `_`. */
  readonly id: string;
  readonly country: string;
  readonly noticeType: string;
  /** As published: HTML entities included. */
  readonly body: string;
  readonly documents: readonly GoldsetDocument[];
}

const BODY_HEADER = "## E'LON MATNI";
const RULE = /^={10,}\s*$/;
const DOCUMENT_HEADER = /^## YUKLANGAN HUJJAT \(([a-z_]+), \d+ belgi\)\s*$/;
const SOURCE_LINE = /^manba:\s*(\S+)\s*$/;

export class GoldsetFormatError extends Error {
  override readonly name = 'GoldsetFormatError';
}

/** Indexes of lines that open a document section: the rule, with the header right after it. */
function sectionStarts(lines: readonly string[]): number[] {
  const starts: number[] = [];
  lines.forEach((line, index) => {
    if (RULE.test(line) && DOCUMENT_HEADER.test(lines[index + 1] ?? '')) {
      starts.push(index);
    }
  });
  return starts;
}

function parseDocument(lines: readonly string[], fileName: string): GoldsetDocument {
  const kind = DOCUMENT_HEADER.exec(lines[1] ?? '')?.[1] ?? 'other';
  const source = SOURCE_LINE.exec(lines[2] ?? '');
  if (source?.[1] === undefined) {
    throw new GoldsetFormatError(`${fileName}: a document section has no "manba:" line`);
  }
  const parsedKind = documentKindSchema.safeParse(kind);
  return {
    kind: parsedKind.success ? parsedKind.data : 'other',
    url: source[1],
    text: lines.slice(3).join('\n').trim(),
  };
}

export function parseGoldset(fileName: string, raw: string): GoldsetNotice {
  // Git stores LF; a Windows checkout may show CRLF. Normalised, never rewritten.
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const [title = ''] = lines;
  const [, country = '', noticeType = ''] = title.replace(/^#\s*/, '').split(' — ');
  const bodyAt = lines.indexOf(BODY_HEADER);
  if (bodyAt < 0) {
    throw new GoldsetFormatError(`${fileName}: no "${BODY_HEADER}" section`);
  }
  const starts = sectionStarts(lines);
  const bodyEnd = starts[0] ?? lines.length;
  const documents = starts.map((start, index) =>
    parseDocument(lines.slice(start, starts[index + 1] ?? lines.length), fileName),
  );
  return {
    id: fileName.split('_')[0] ?? fileName,
    country: country.trim(),
    noticeType: noticeType.trim(),
    body: lines
      .slice(bodyAt + 1, bodyEnd)
      .join('\n')
      .trim(),
    documents,
  };
}
