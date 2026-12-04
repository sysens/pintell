import type {
  BidderRole,
  Money,
  RadarEvidence,
  RadarFinding,
  RadarResult,
} from '@pintell/contracts';

export type ReportLabel =
  | 'heading'
  | 'notice'
  | 'project'
  | 'title'
  | 'country'
  | 'signals'
  | 'pending'
  | 'sources'
  | 'awards'
  | 'page'
  | 'about'
  | 'readMe'
  | 'pageNo';

export const SIGNAL_COLUMNS = [
  'number',
  'scope',
  'level',
  'check',
  'basis',
  'finding',
  'findingLevel',
  'confidence',
  'whatToDo',
  'quotes',
  'keyWords',
  'links',
  'rule',
  'ruleQuote',
  'ruleLink',
  'notes',
] as const;
export const COVERAGE_COLUMNS = [
  'scope',
  'check',
  'basis',
  'result',
  'level',
  'findings',
  'checked',
] as const;
export const AWARD_COLUMNS = [
  'notice',
  'awardDate',
  'title',
  'role',
  'firm',
  'firmCountry',
  'jvMembers',
  'bidPrice',
  'evaluatedPrice',
  'contractPrice',
  'reason',
  'link',
] as const;
export const MANUAL_COLUMNS = ['manualCheck', 'how', 'done'] as const;
export const SOURCE_COLUMNS = ['source', 'where', 'link'] as const;

export type ReportColumn =
  | (typeof SIGNAL_COLUMNS)[number]
  | (typeof COVERAGE_COLUMNS)[number]
  | (typeof AWARD_COLUMNS)[number]
  | (typeof MANUAL_COLUMNS)[number]
  | (typeof SOURCE_COLUMNS)[number];

/** Every word of the report in the reader's language (built from `webTenders.radarReport` and the radar's own messages). */
export interface RadarReportTexts {
  readonly sheet: Readonly<
    Record<'summary' | 'signals' | 'coverage' | 'awards' | 'manual' | 'sources', string>
  >;
  readonly label: (key: ReportLabel) => string;
  readonly column: (key: ReportColumn) => string;
  readonly code: (result: RadarResult) => string;
  readonly hint: (result: RadarResult) => string;
  readonly scope: (result: RadarResult) => string;
  readonly basis: (result: RadarResult) => string;
  readonly outcome: (result: RadarResult) => string;
  readonly severity: (severity: RadarFinding['severity']) => string;
  readonly confidence: (finding: RadarFinding) => string;
  readonly reason: (result: RadarResult) => string;
  readonly finding: (finding: RadarFinding) => string;
  readonly clear: (result: RadarResult) => string;
  readonly whatToDo: (result: RadarResult) => string;
  readonly evidenceKind: (evidence: RadarEvidence) => string;
  readonly role: (role: BidderRole) => string;
  readonly date: (iso: string) => string;
  readonly money: (money: Money) => string;
  /** The summary's lines on what was read and when (computed, compared, lists, Panel, ISR). */
  readonly provenance: readonly string[];
  readonly description: string;
  readonly readMe: string;
  readonly projectPending: string;
  readonly awardsShown: (shown: number, total: number) => string;
  readonly noAwards: string;
  readonly manual: readonly { readonly name: string; readonly how: string }[];
}
