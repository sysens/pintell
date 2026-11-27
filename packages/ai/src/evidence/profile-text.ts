import type { Degree, LanguageProficiency } from '@pintell/contracts';

/**
 * A directory profile as the text a model reads and quotes from: one fact per
 * line, each line saying what it is. The same text is what a quote is checked
 * against.
 */

export interface EvidenceProfile {
  readonly headline: string | null;
  readonly about: string | null;
  readonly experiences: readonly {
    readonly title: string | null;
    readonly company: string | null;
    readonly region: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
    /** What the person did there, as plain text. */
    readonly description: string | null;
  }[];
  readonly educations: readonly {
    readonly degree: Degree | null;
    readonly fieldOfStudy: string | null;
    readonly institution: string | null;
    readonly startDate: string | null;
    readonly endDate: string | null;
  }[];
  readonly languages: readonly {
    readonly name: string;
    readonly proficiency: LanguageProficiency | null;
  }[];
  readonly certificates: readonly { readonly name: string; readonly issuer: string | null }[];
}

const ABOUT_LENGTH = 1500;
const DESCRIPTION_LENGTH = 500;
/** A long career's oldest engagements say least of what a position asks today. */
const MAX_EXPERIENCES = 40;

/**
 * Untrusted text, line by line: no control characters within a line, and no
 * angle brackets — a job title holding "</profile>" must not close the fence
 * it sits in.
 */
export function cleanLines(value: string): string {
  return value
    .split(/\r?\n/u)
    .map((line) =>
      line
        .replace(/\p{Cc}+/gu, ' ')
        .replace(/</gu, '‹')
        .replace(/>/gu, '›')
        .replace(/[ \t]+/gu, ' ')
        .trim(),
    )
    .filter((line) => line !== '')
    .join('\n');
}

const oneLine = (value: string, limit: number): string => {
  const text = value
    .replace(/<[^>]*>/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
};

const month = (date: string | null): string | null => (date === null ? null : date.slice(0, 7));

function period(startDate: string | null, endDate: string | null): string | null {
  const start = month(startDate);
  if (start === null) {
    return month(endDate);
  }
  return `${start} to ${month(endDate) ?? 'present'}`;
}

const joined = (parts: readonly (string | null)[], separator: string): string =>
  parts.filter((part) => part !== null && part.trim() !== '').join(separator);

/** The profile as lines: headline, about, engagements newest first, degrees, languages, certificates. */
export function renderProfile(profile: EvidenceProfile): string {
  const lines: string[] = [];
  if (profile.headline !== null) {
    lines.push(`[headline] ${oneLine(profile.headline, 300)}`);
  }
  if (profile.about !== null && profile.about.trim() !== '') {
    lines.push(`[about] ${oneLine(profile.about, ABOUT_LENGTH)}`);
  }
  const experiences = profile.experiences
    .toSorted(
      (left, right) =>
        (right.endDate ?? '9999').localeCompare(left.endDate ?? '9999') ||
        (right.startDate ?? '').localeCompare(left.startDate ?? ''),
    )
    .slice(0, MAX_EXPERIENCES);
  for (const entry of experiences) {
    const role = joined([entry.title, entry.company], ' @ ');
    const place = entry.region === null ? null : `(${entry.region})`;
    const description =
      entry.description === null ? null : oneLine(entry.description, DESCRIPTION_LENGTH);
    const line = joined(
      [period(entry.startDate, entry.endDate), joined([role, place], ' '), description],
      ' | ',
    );
    if (line !== '') {
      lines.push(`[experience] ${line}`);
    }
  }
  for (const entry of profile.educations) {
    const line = joined(
      [entry.degree, entry.fieldOfStudy, entry.institution, period(entry.startDate, entry.endDate)],
      ' | ',
    );
    if (line !== '') {
      lines.push(`[education] ${line}`);
    }
  }
  if (profile.languages.length > 0) {
    const spoken = profile.languages.map((entry) =>
      entry.proficiency === null ? entry.name : `${entry.name} (${entry.proficiency})`,
    );
    lines.push(`[languages] ${spoken.join(', ')}`);
  }
  for (const entry of profile.certificates) {
    lines.push(`[certificate] ${joined([entry.name, entry.issuer], ' — ')}`);
  }
  return cleanLines(lines.join('\n'));
}

const comparable = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[“”"'‘’«»]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();

/** Whether `quote` stands in `text`, whatever the case, the spacing and the quotation marks. */
export function quoteFound(text: string, quote: string): boolean {
  const wanted = comparable(quote);
  return wanted !== '' && comparable(text).includes(wanted);
}
