import {
  EVIDENCE_REQUIREMENTS,
  type EvidenceRequirementId,
  type ExpertMatch,
  type ExpertSearchDetail,
  type ExpertSearchPosition,
  type LocalizedText,
  MATCH_FACTORS,
  type MatchFactor,
  type MatchFactorResult,
  type MatchOutcome,
} from '@pintell/contracts';

import { inLocale } from '@/lib/compliance/localized';

/** A spreadsheet cell: text, a number, or empty. */
export type Cell = string | number | null;

/** One sheet of the download: its tab name and its rows, the header first. */
export interface Sheet {
  readonly name: string;
  readonly rows: readonly (readonly Cell[])[];
}

export const POSITION_COLUMNS = [
  'code',
  'position',
  'count',
  'keyExpert',
  'leader',
  'points',
  'personMonths',
  'generalYears',
  'specificYears',
  'specificExperience',
  'similar',
  'education',
  'languages',
  'qualifications',
  'seat',
  'candidates',
  'quote',
] as const;

export const CANDIDATE_COLUMNS = [
  'code',
  'position',
  'rank',
  'expert',
  'job',
  'company',
  'linkedin',
  'fit',
  'coverage',
  'ai',
] as const;

type ColumnKey = (typeof POSITION_COLUMNS)[number] | (typeof CANDIDATE_COLUMNS)[number];

/** The words of the download, in the reader's language. */
export interface ExportLabels {
  readonly positionsSheet: string;
  readonly candidatesSheet: string;
  readonly column: Readonly<Record<ColumnKey, string>>;
  readonly factor: Readonly<Record<MatchFactor, string>>;
  /** "AI: role", "AI: education": the columns of the evidence check. */
  readonly requirement: Readonly<Record<EvidenceRequirementId, string>>;
  readonly outcome: Readonly<Record<MatchOutcome, string>>;
  readonly yes: string;
  readonly no: string;
}

function yesNo(value: boolean | null, labels: ExportLabels): Cell {
  return value === null ? null : value ? labels.yes : labels.no;
}

function positionRow(
  position: ExpertSearchPosition,
  labels: ExportLabels,
  locale: keyof LocalizedText,
): Cell[] {
  return [
    position.code,
    position.title,
    position.count,
    yesNo(position.isKeyExpert, labels),
    position.isTeamLeader ? labels.yes : null,
    position.maxPoints,
    position.personMonths,
    position.generalExperienceYears,
    position.specificExperienceYears,
    position.specificExperience,
    position.similarAssignments,
    position.education,
    position.languageRequirements,
    position.minimumQualifications,
    position.seat === null ? null : inLocale(position.seat.name, locale),
    position.candidates,
    position.evidenceQuote,
  ];
}

/** "meets (12 / 10) — Senior Highway Engineer": the outcome, the figures behind it, the profile's words. */
function factorCell(result: MatchFactorResult | undefined, labels: ExportLabels): Cell {
  if (result === undefined) {
    return null;
  }
  const figures =
    result.held === null || result.asked === null ? '' : ` (${result.held} / ${result.asked})`;
  const words = result.evidence === null ? '' : ` — ${result.evidence}`;
  return `${labels.outcome[result.outcome]}${figures}${words}`;
}

function candidateRow(
  position: ExpertSearchPosition,
  match: ExpertMatch,
  rank: number,
  labels: ExportLabels,
): Cell[] {
  const { expert, evidence } = match;
  const byFactor = new Map(match.factors.map((result) => [result.factor, result]));
  const byRequirement = new Map(evidence?.items.map((item) => [item.requirement, item]) ?? []);
  return [
    position.code,
    position.title,
    rank,
    expert.fullName,
    expert.latestJob?.jobTitle?.name ?? null,
    expert.latestJob?.company?.name ?? null,
    expert.linkedinUrl,
    match.score,
    Math.round(match.coverage * 100),
    evidence?.score ?? null,
    ...MATCH_FACTORS.map((factor) => factorCell(byFactor.get(factor), labels)),
    ...EVIDENCE_REQUIREMENTS.map((requirement) => {
      const item = byRequirement.get(requirement);
      if (item === undefined) {
        return null;
      }
      const quote = item.quote === null ? '' : ` — "${item.quote}"`;
      return `${labels.outcome[item.outcome]}${quote}. ${item.reason}`;
    }),
  ];
}

/**
 * A ready search as two sheets: the positions the document asks for, and the
 * experts suggested for each, one row per expert, with every factor of the fit
 * and, once checked, what the AI quoted from the profile.
 */
export function searchSheets(
  search: Pick<ExpertSearchDetail, 'positions'>,
  labels: ExportLabels,
  locale: keyof LocalizedText,
): Sheet[] {
  const candidates: Cell[][] = [
    [
      ...CANDIDATE_COLUMNS.map((column) => labels.column[column]),
      ...MATCH_FACTORS.map((factor) => labels.factor[factor]),
      ...EVIDENCE_REQUIREMENTS.map((requirement) => labels.requirement[requirement]),
    ],
  ];
  for (const position of search.positions) {
    position.matches.forEach((match, index) => {
      candidates.push(candidateRow(position, match, index + 1, labels));
    });
  }
  return [
    {
      name: labels.positionsSheet,
      rows: [
        POSITION_COLUMNS.map((column) => labels.column[column]),
        ...search.positions.map((position) => positionRow(position, labels, locale)),
      ],
    },
    { name: labels.candidatesSheet, rows: candidates },
  ];
}

/** A file name from the search's title: no characters a file system refuses, `.xlsx` at the end. */
export function exportFilename(title: string): string {
  const name = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 120);
  return `${name === '' ? 'experts' : name}.xlsx`;
}
