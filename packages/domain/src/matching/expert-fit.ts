import type { Degree, MatchFactor, MatchOutcome } from '@pintell/contracts';

/**
 * How well one directory expert fits one position a tender names, on what the
 * position states and the profile shows. Same rules as the organization
 * match beside it: a profile that says nothing of a factor is `unknown`,
 * never a miss, and `coverage` says how much of the ask could be checked at
 * all — most directory profiles list a headline and no dates.
 */

/** What a position asks, as its reading stated it. */
export interface PositionAsk {
  readonly title: string;
  readonly generalExperienceYears: number | null;
  readonly specificExperienceYears: number | null;
  readonly education: string | null;
  readonly minimumQualifications: string | null;
  readonly languageRequirements: string | null;
}

/** What a directory profile shows. */
export interface ExpertProfileFacts {
  /** The headline and the job titles: whatever names what the person does. */
  readonly titles: readonly string[];
  readonly experienceYears: number | null;
  readonly degree: Degree | null;
  /** Language names as the profile lists them. */
  readonly languages: readonly string[];
}

export interface ExpertFit {
  /** 0 to 100: the share of what could be checked that the profile meets. */
  readonly score: number;
  /** 0 to 1: how much of what the position asks the profile says anything about. */
  readonly coverage: number;
  readonly factors: readonly { readonly factor: MatchFactor; readonly outcome: MatchOutcome }[];
}

/** The title says who the person is; years, degree and languages say whether they qualify. */
export const EXPERT_FIT_WEIGHTS: Readonly<Record<Exclude<MatchFactor, 'seat'>, number>> = {
  title: 30,
  experience: 30,
  education: 20,
  languages: 20,
};

/** Words every title carries and none distinguishes. */
const GENERIC = new Set([
  'engineer',
  'specialist',
  'expert',
  'senior',
  'junior',
  'international',
  'national',
  'key',
  'consultant',
  'officer',
  'and',
  'or',
  'of',
  'the',
  'for',
  'in',
  'no',
  'инженер',
  'специалист',
  'эксперт',
  'по',
  'и',
]);

/** The distinguishing words of a title, singular and lower-case. */
export function titleWords(title: string): string[] {
  const words = title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !GENERIC.has(word) && !/^k?e?\d+$/u.test(word))
    .map((word) => (word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));
  return [...new Set(words)];
}

/**
 * The titles a position accepts, each as its distinguishing words. A slash or
 * an "or" names alternatives ("Structural/Civil Engineer", "Site Supervisor /
 * Road Inspector"): either fills the seat. What stands in brackets says where
 * or for what ("(ALC in Balkhi district)"), not who — unless the brackets are
 * all the title has.
 */
export function titleAlternatives(title: string): string[][] {
  const plain = title.replace(/\([^)]*\)/gu, ' ');
  return (titleWords(plain).length === 0 ? title : plain)
    .split(/\/|(?<!\p{L})(?:or|или)(?!\p{L})/iu)
    .map(titleWords)
    .filter((words) => words.length > 0);
}

function titleOutcome(ask: PositionAsk, profile: ExpertProfileFacts): MatchOutcome {
  const wanted = titleAlternatives(ask.title);
  const shown = new Set(profile.titles.flatMap(titleWords));
  if (wanted.length === 0 || shown.size === 0) {
    return 'unknown';
  }
  // Half of a title's words: "Senior Bridge Design Engineer" fits a "Bridge Engineer".
  const fits = (words: readonly string[]): boolean =>
    words.filter((word) => shown.has(word)).length * 2 >= words.length;
  return wanted.some(fits) ? 'met' : 'unmet';
}

const DEGREE_RANK: Readonly<Record<Degree, number>> = { bachelor: 1, master: 2, phd: 3 };

const DEGREE_MARKS: readonly (readonly [Degree, RegExp])[] = [
  ['phd', /\bph\.?\s?d\b|doctora|кандидат\p{L}*\s+наук|доктор\p{L}*\s+наук/iu],
  ['master', /master|\bm\.?\s?sc\b|\bmba\b|postgraduate|advanced\s+degree|магистр/iu],
  [
    'bachelor',
    /bachelor|\bb\.?\s?sc\b|\bb\.?\s?eng\b|\bbs\b|\bbe\b|university\s+degree|degree\s+in|graduate|высш\p{L}+\s+(?:техническ\p{L}+\s+)?образовани|диплом/iu,
  ],
];

/**
 * The lowest degree a requirement accepts: the level it names first. "A
 * degree in civil engineering, preferably a Master's" asks for a degree;
 * "MSc or PhD" asks for a Master's.
 */
export function requiredDegree(text: string | null): Degree | null {
  if (text === null) {
    return null;
  }
  let first: { readonly degree: Degree; readonly at: number } | null = null;
  for (const [degree, pattern] of DEGREE_MARKS) {
    const at = text.search(pattern);
    if (at >= 0 && (first === null || at < first.at)) {
      first = { degree, at };
    }
  }
  return first?.degree ?? null;
}

const LANGUAGES = [
  'english',
  'russian',
  'arabic',
  'french',
  'spanish',
  'german',
  'portuguese',
  'turkish',
  'chinese',
  'tajik',
  'uzbek',
  'kazakh',
  'kyrgyz',
  'romanian',
] as const;

/** A clause that names a language as welcome rather than required. */
const OPTIONAL = /advantage|prefer|desir|asset|\bplus\b|beneficial|желательн|преимуществ/iu;

/** The languages a requirement makes mandatory, lower-case English names. */
export function requiredLanguages(text: string | null): string[] {
  if (text === null) {
    return [];
  }
  const clauses = text.split(/[;.\n]+/u).filter((clause) => !OPTIONAL.test(clause));
  const body = clauses.join(' ').toLowerCase();
  return LANGUAGES.filter((language) => new RegExp(`\\b${language}\\b`, 'u').test(body));
}

/** The factors the position asks about, each with what the profile shows. */
function outcomes(
  ask: PositionAsk,
  profile: ExpertProfileFacts,
): { readonly factor: Exclude<MatchFactor, 'seat'>; readonly outcome: MatchOutcome }[] {
  const asked: { factor: Exclude<MatchFactor, 'seat'>; outcome: MatchOutcome }[] = [
    { factor: 'title', outcome: titleOutcome(ask, profile) },
  ];
  const years = ask.generalExperienceYears ?? ask.specificExperienceYears;
  if (years !== null) {
    const held = profile.experienceYears;
    asked.push({
      factor: 'experience',
      outcome: held === null ? 'unknown' : held >= years ? 'met' : 'unmet',
    });
  }
  const degree = requiredDegree(ask.education ?? ask.minimumQualifications);
  if (degree !== null) {
    asked.push({
      factor: 'education',
      outcome:
        profile.degree === null
          ? 'unknown'
          : DEGREE_RANK[profile.degree] >= DEGREE_RANK[degree]
            ? 'met'
            : 'unmet',
    });
  }
  const languages = requiredLanguages(ask.languageRequirements ?? ask.minimumQualifications);
  if (languages.length > 0) {
    const spoken = new Set(profile.languages.map((language) => language.toLowerCase().trim()));
    asked.push({
      factor: 'languages',
      outcome:
        spoken.size === 0
          ? 'unknown'
          : languages.every((language) => spoken.has(language))
            ? 'met'
            : 'unmet',
    });
  }
  return asked;
}

export function scoreExpertFit(ask: PositionAsk, profile: ExpertProfileFacts): ExpertFit {
  const factors = outcomes(ask, profile);
  const weightOf = (wanted: readonly MatchOutcome[]): number =>
    factors
      .filter((entry) => wanted.includes(entry.outcome))
      .reduce((sum, entry) => sum + EXPERT_FIT_WEIGHTS[entry.factor], 0);
  const asked = weightOf(['met', 'unmet', 'unknown']);
  const known = weightOf(['met', 'unmet']);
  return {
    score: known === 0 ? 0 : Math.round((100 * weightOf(['met'])) / known),
    coverage: asked === 0 ? 0 : Math.round((100 * known) / asked) / 100,
    factors: [{ factor: 'seat', outcome: 'met' }, ...factors],
  };
}

/** What is shown met, less what is shown missed; what is unknown counts for nothing either way. */
function evidence(fit: ExpertFit): number {
  return fit.factors.reduce((sum, { factor, outcome }) => {
    const weight = factor === 'seat' ? 0 : EXPERT_FIT_WEIGHTS[factor];
    return sum + (outcome === 'met' ? weight : outcome === 'unmet' ? -weight : 0);
  }, 0);
}

/**
 * Best fit first, by the evidence for it: an expert shown to meet three
 * things stands before one whose headline is all that is known, who stands
 * before one shown to lack the experience. Ties go to the higher score.
 */
export function compareExpertFits(left: ExpertFit, right: ExpertFit): number {
  return evidence(right) - evidence(left) || right.score - left.score;
}
