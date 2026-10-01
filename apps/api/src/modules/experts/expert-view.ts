import {
  type CefrLevel,
  DEGREES,
  type Degree,
  type ExpertDirectoryCard,
  type ExpertLatestJob,
  type ExpertRoleRef,
  httpUrlSchema,
  type LanguageProficiency,
  type Locale,
  type LocalizedText,
  type NamedRef,
  type TermKind,
} from '@pintell/contracts';

const DAY_MS = 86_400_000;
const DAYS_PER_YEAR = 365.25;

export interface DatedPeriod {
  readonly startDate: string | null;
  readonly endDate: string | null;
}

/**
 * Whole years covered by dated experience, overlapping engagements merged (a
 * consultant on two contracts at once did not work two years in one). An
 * ongoing engagement counts to `today`; a row without a start says nothing
 * about time. Null when nothing is dated.
 */
export function experienceYears(periods: readonly DatedPeriod[], today: string): number | null {
  const todayMs = Date.parse(today);
  const spans = periods
    .flatMap((period): [number, number][] => {
      if (period.startDate === null) {
        return [];
      }
      const start = Date.parse(period.startDate);
      const end = period.endDate === null ? todayMs : Date.parse(period.endDate);
      return Number.isFinite(start) && Number.isFinite(end) && end >= start ? [[start, end]] : [];
    })
    .sort((left, right) => left[0] - right[0]);
  const first = spans[0];
  if (first === undefined) {
    return null;
  }
  let covered = 0;
  let [currentStart, currentEnd] = first;
  for (const [start, end] of spans.slice(1)) {
    if (start <= currentEnd) {
      currentEnd = Math.max(currentEnd, end);
    } else {
      covered += currentEnd - currentStart;
      currentStart = start;
      currentEnd = end;
    }
  }
  covered += currentEnd - currentStart;
  return Math.floor(covered / DAY_MS / DAYS_PER_YEAR);
}

/** A three-language name row (`name_en`, `name_uz`, `name_ru`). */
export interface NamedRow {
  readonly nameEn: string;
  readonly nameUz: string;
  readonly nameRu: string;
}

export function localized(row: NamedRow): LocalizedText {
  return { en: row.nameEn, uz: row.nameUz, ru: row.nameRu };
}

/** The name in `locale`, the English one when that translation is blank. */
export function nameIn(row: NamedRow, locale: Locale): string {
  const value = localized(row)[locale].trim();
  return value === '' ? row.nameEn : value;
}

export interface RoleRow extends NamedRow {
  readonly expertId: string;
  readonly slug: string;
  readonly familySlug: string | null;
  readonly familyNameEn: string | null;
  readonly familyNameUz: string | null;
  readonly familyNameRu: string | null;
}

export function toRoleRef(row: RoleRow): ExpertRoleRef {
  const name = localized(row);
  if (row.familySlug === null) {
    // A link to a family itself: the family is its own group.
    return { slug: row.slug, name, familySlug: row.slug, familyName: name };
  }
  return {
    slug: row.slug,
    name,
    familySlug: row.familySlug,
    familyName: {
      en: row.familyNameEn ?? '',
      uz: row.familyNameUz ?? '',
      ru: row.familyNameRu ?? '',
    },
  };
}

/** A stored profile URL rendered only when it is a real http(s) link. */
export function safeUrl(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const parsed = httpUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export interface CardBase {
  readonly id: string;
  readonly fullName: string;
  readonly photoKey: string | null;
  readonly briefInfo: string | null;
  readonly linkedinUrl: string | null;
  readonly category: NamedRef | null;
  readonly updatedAt: Date;
}

/** One engagement: dated for the years count, named for the latest job. */
export interface EngagementRow extends DatedPeriod {
  readonly expertId: string;
  readonly jobId: string | null;
  readonly jobName: string | null;
  readonly companyId: string | null;
  readonly companyName: string | null;
  readonly regionId: string | null;
  readonly regionName: string | null;
}

export interface DegreeRow {
  readonly expertId: string;
  readonly degree: Degree | null;
  readonly fieldOfStudy: string | null;
  readonly institutionId: string | null;
  readonly institutionName: string | null;
}

export interface CardParts {
  readonly roles: readonly RoleRow[];
  /** Jobs and skills linked on the profile. */
  readonly terms: readonly (NamedRef & { readonly expertId: string; readonly kind: TermKind })[];
  readonly languages: readonly (NamedRef & {
    readonly expertId: string;
    readonly level: CefrLevel | null;
    readonly proficiency: LanguageProficiency | null;
  })[];
  readonly periods: readonly EngagementRow[];
  readonly degrees: readonly DegreeRow[];
}

function ref(id: string | null, name: string | null): NamedRef | null {
  return id === null || name === null ? null : { id, name };
}

/**
 * The engagement a reader checks first (legacy): ongoing ones before ended
 * ones, then the latest end and start; rows naming neither a job nor an
 * employer say nothing worth a line.
 */
export function latestJob(rows: readonly EngagementRow[]): ExpertLatestJob | null {
  const [latest] = rows
    .filter((row) => row.jobName !== null || row.companyName !== null)
    .toSorted(
      (left, right) =>
        (right.endDate ?? '9999').localeCompare(left.endDate ?? '9999') ||
        (right.startDate ?? '').localeCompare(left.startDate ?? ''),
    );
  return latest === undefined
    ? null
    : {
        jobTitle: ref(latest.jobId, latest.jobName),
        company: ref(latest.companyId, latest.companyName),
        region: ref(latest.regionId, latest.regionName),
        ongoing: latest.endDate === null,
      };
}

/** The highest degree held (`phd` over `master` over `bachelor`). */
export function highestDegree(rows: readonly DegreeRow[]): ExpertDirectoryCard['degree'] {
  const rank = (row: DegreeRow): number => (row.degree === null ? -1 : DEGREES.indexOf(row.degree));
  const [best] = rows.filter((row) => row.degree !== null).toSorted((a, b) => rank(b) - rank(a));
  return best === undefined
    ? null
    : {
        degree: best.degree,
        fieldOfStudy: best.fieldOfStudy,
        institution: ref(best.institutionId, best.institutionName),
      };
}

function grouped<Row extends { readonly expertId: string }>(
  rows: readonly Row[],
): Map<string, Row[]> {
  const byExpert = new Map<string, Row[]>();
  for (const row of rows) {
    byExpert.set(row.expertId, [...(byExpert.get(row.expertId) ?? []), row]);
  }
  return byExpert;
}

/** Directory cards in the order of `bases`; `photoUrl` resolves a stored key to a link. */
export function toCards(
  bases: readonly CardBase[],
  parts: CardParts,
  photoUrl: (key: string) => string | null,
  today: string,
): ExpertDirectoryCard[] {
  const roles = grouped(parts.roles);
  const linked = grouped(parts.terms);
  const languages = grouped(parts.languages);
  const periods = grouped(parts.periods);
  const degrees = grouped(parts.degrees);
  const named = (rows: readonly { id: string; name: string }[]): NamedRef[] =>
    rows.map((row) => ({ id: row.id, name: row.name }));
  return bases.map((base) => {
    const terms = linked.get(base.id) ?? [];
    return {
      id: base.id,
      fullName: base.fullName,
      photoUrl: base.photoKey === null ? null : photoUrl(base.photoKey),
      briefInfo: base.briefInfo,
      category: base.category,
      roles: (roles.get(base.id) ?? []).map(toRoleRef),
      experienceYears: experienceYears(periods.get(base.id) ?? [], today),
      updatedAt: base.updatedAt.toISOString(),
      jobs: named(terms.filter((term) => term.kind === 'job')),
      skills: named(terms.filter((term) => term.kind === 'skill')),
      languages: (languages.get(base.id) ?? []).map((language) => ({
        language: { id: language.id, name: language.name },
        level: language.level,
        proficiency: language.proficiency,
      })),
      latestJob: latestJob(periods.get(base.id) ?? []),
      degree: highestDegree(degrees.get(base.id) ?? []),
      linkedinUrl: safeUrl(base.linkedinUrl),
    };
  });
}
