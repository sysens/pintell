import type { Degree, LanguageProficiency } from '@pintell/contracts';

import { coveredYears } from './engagement-years.js';
import {
  clauses,
  countriesIn,
  isIn,
  NOT_A_FIELD,
  requiredDegree,
  requiredFields,
  requiredLanguages,
  welcomedLanguages,
} from './expert-fit-asks.js';
import {
  assess,
  type Assessed,
  EXPERT_FIT_GROUP_WEIGHTS,
  type ExpertFit,
  type FitFactor,
  grade,
  type GroupWeights,
  yearsShown,
} from './expert-fit-grade.js';
import {
  distinctWords,
  fits,
  inSpecialty,
  readTitle,
  specialtyOf,
  titleAlternatives,
} from './expert-fit-titles.js';
import { seatForPosition } from './expert-seats.js';

/**
 * How well one directory expert fits one position a tender names, on what the
 * position states and the profile shows, one requirement at a time: the role
 * the title names, years in that specialty (counted from the dated
 * engagements, overlaps merged), assignments held in it, years overall, the
 * degree and its field, the languages and the countries worked in.
 *
 * Same rules as the organization match beside it: a profile that says nothing
 * of a factor is `unknown`, never a miss, and `coverage` says how much of the
 * ask could be checked at all. A factor is `unmet` only where the profile
 * shows the contrary (a career too short, a lower degree, other titles), and
 * an expert whose career or degree is shown short of what is required scores
 * `MAX_SCORE_WITH_GAP` at most. Rules read titles, dates and lists; they do
 * not read prose, so what only a CV's text can show (a contract form, a
 * certificate, a financier) stays unassessed here.
 */

/** What a position asks, as its reading stated it. */
export interface PositionAsk {
  readonly title: string;
  readonly generalExperienceYears: number | null;
  readonly specificExperienceYears: number | null;
  readonly similarAssignments: number | null;
  readonly education: string | null;
  readonly minimumQualifications: string | null;
  readonly languageRequirements: string | null;
}

/** One engagement of a profile: what the person was, where and when. */
export interface ExpertEngagement {
  readonly title: string | null;
  /** The country or region it was held in, as the profile names it. */
  readonly region: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
}

/** What a directory profile shows. */
export interface ExpertProfileFacts {
  /** The headline and the job titles: whatever names what the person does. */
  readonly titles: readonly string[];
  readonly experienceYears: number | null;
  /** The highest degree held. */
  readonly degree: Degree | null;
  /** What the degrees are in, as the profile words them. */
  readonly fieldsOfStudy: readonly string[];
  readonly languages: readonly {
    readonly name: string;
    readonly proficiency: LanguageProficiency | null;
  }[];
  readonly engagements: readonly ExpertEngagement[];
}

/** A career this close to the years asked is short of them, not a miss. */
const NEAR_MISS_SHARE = 0.75;
const DEGREE_RANK: Readonly<Record<Degree, number>> = { bachelor: 1, master: 2, phd: 3 };

function latestTitle(engagements: readonly ExpertEngagement[]): string | null {
  const [latest] = engagements.toSorted(
    (left, right) =>
      (right.endDate ?? '9999').localeCompare(left.endDate ?? '9999') ||
      (right.startDate ?? '').localeCompare(left.startDate ?? ''),
  );
  return latest?.title ?? null;
}

/**
 * A list the position asks of. `each`: every entry of it counts (the
 * languages required); otherwise any one of it answers (a welcome language,
 * a country of the region).
 */
function listed(
  factor: FitFactor,
  wanted: readonly string[],
  shown: readonly string[],
  options: { readonly preferred: boolean; readonly each: boolean },
): Assessed[] {
  if (wanted.length === 0) {
    return [];
  }
  // A profile lists what its owner chose to list: what is absent is not shown missing.
  if (shown.length === 0) {
    return [assess(factor, 'unknown', { preferred: options.preferred })];
  }
  const share = options.each ? Math.min(1, shown.length / wanted.length) : 1;
  return [
    assess(factor, share === 1 ? 'met' : 'partial', {
      preferred: options.preferred,
      evidence: shown.join(', '),
      credit: share,
    }),
  ];
}

/**
 * One position, read once, held against every candidate of its seat:
 * `expertFitScorer(ask, today)(profile)`. `today` is where an ongoing
 * engagement is counted to; `weights` what each group of factors counts for.
 */
export function expertFitScorer(
  ask: PositionAsk,
  today: string,
  weights: GroupWeights = EXPERT_FIT_GROUP_WEIGHTS,
): (profile: ExpertProfileFacts) => ExpertFit {
  const alternatives = titleAlternatives(ask.title);
  const seat = seatForPosition(ask.title);
  const specialty = specialtyOf(ask.title);
  const yearsOverall = ask.generalExperienceYears ?? ask.specificExperienceYears;
  // A document that gives one figure gives it for the work the position does.
  const yearsInSpecialty = ask.specificExperienceYears ?? ask.generalExperienceYears;
  const degree = requiredDegree(ask.education ?? ask.minimumQualifications);
  const fields = requiredFields(ask.education);
  const languageText = ask.languageRequirements ?? ask.minimumQualifications;
  const languages = {
    required: requiredLanguages(languageText),
    welcomed: welcomedLanguages(languageText),
  };
  const places = clauses(ask.languageRequirements);
  const regions = {
    required: countriesIn(places.required),
    welcomed: countriesIn(places.welcomed),
  };

  function title(profile: ExpertProfileFacts): Assessed {
    const shown = profile.titles.filter((entry) => entry.trim() !== '');
    if (alternatives.length === 0 || shown.length === 0) {
      return assess('title', 'unknown');
    }
    const fitting = shown.find((entry) => {
      const reading = readTitle(entry);
      return (
        alternatives.some((wanted) => fits(wanted, reading.words)) ||
        (seat !== null && reading.seat === seat)
      );
    });
    return fitting === undefined
      ? assess('title', 'unmet')
      : assess('title', 'met', { evidence: fitting });
  }

  function inField(engagements: readonly ExpertEngagement[], years: number): Assessed[] {
    const asked: Assessed[] = [];
    if (yearsInSpecialty !== null) {
      asked.push(
        years === 0
          ? assess('specific', 'unknown', { asked: yearsInSpecialty })
          : yearsShown('specific', yearsInSpecialty, years, latestTitle(engagements)),
      );
    }
    if (ask.similarAssignments !== null) {
      // An engagement may cover several assignments: fewer of them than asked proves nothing.
      asked.push(
        engagements.length >= ask.similarAssignments
          ? assess('similar', 'met', { asked: ask.similarAssignments, held: engagements.length })
          : assess('similar', 'unknown', { asked: ask.similarAssignments }),
      );
    }
    return asked;
  }

  function overall(profile: ExpertProfileFacts): Assessed[] {
    const held = profile.experienceYears;
    if (yearsOverall === null) {
      return [];
    }
    if (held === null) {
      return [assess('experience', 'unknown', { asked: yearsOverall })];
    }
    return [
      held >= yearsOverall * NEAR_MISS_SHARE
        ? yearsShown('experience', yearsOverall, held, null)
        : assess('experience', 'unmet', { asked: yearsOverall, held }),
    ];
  }

  function education(profile: ExpertProfileFacts): Assessed[] {
    const asked: Assessed[] = [];
    if (degree !== null && profile.degree === null) {
      asked.push(assess('education', 'unknown'));
    } else if (degree !== null && profile.degree !== null) {
      const held = DEGREE_RANK[profile.degree] >= DEGREE_RANK[degree];
      asked.push(assess('education', held ? 'met' : 'unmet'));
    }
    if (fields.length > 0) {
      // A field that names none of them may still be "a related discipline": not a miss.
      const named = profile.fieldsOfStudy.find((field) => {
        const shown = new Set(distinctWords(field, NOT_A_FIELD));
        return fields.some((wanted) => shown.has(wanted));
      });
      asked.push(
        named === undefined
          ? assess('field', 'unknown')
          : assess('field', 'met', { evidence: named }),
      );
    }
    return asked;
  }

  return (profile) => {
    const held = profile.engagements.filter(
      (entry) => entry.title !== null && inSpecialty(entry.title, specialty),
    );
    const specialtyYears = coveredYears(held, today) ?? 0;
    const spoken = new Map(
      profile.languages.map((entry) => [entry.name.toLowerCase().trim(), entry.name]),
    );
    const speaks = (wanted: readonly string[]): string[] =>
      wanted.flatMap((language) => spoken.get(language) ?? []);
    const places = [...new Set(profile.engagements.flatMap((entry) => entry.region ?? []))];
    const worked = (wanted: readonly string[]): string[] =>
      places.filter((place) => isIn(place, wanted));
    const assessed = [
      title(profile),
      ...inField(held, specialtyYears),
      ...overall(profile),
      ...education(profile),
      ...listed('languages', languages.required, speaks(languages.required), {
        preferred: false,
        each: true,
      }),
      ...listed('languages', languages.welcomed, speaks(languages.welcomed), {
        preferred: true,
        each: false,
      }),
      ...listed('region', regions.required, worked(regions.required), {
        preferred: false,
        each: false,
      }),
      ...listed('region', regions.welcomed, worked(regions.welcomed), {
        preferred: true,
        each: false,
      }),
    ];
    return { ...grade(assessed, weights), specialtyYears };
  };
}

export function scoreExpertFit(
  ask: PositionAsk,
  profile: ExpertProfileFacts,
  today: string,
): ExpertFit {
  return expertFitScorer(ask, today)(profile);
}
