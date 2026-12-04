import type { EvidenceRequirementId, MatchOutcome } from '@pintell/contracts';

import {
  assess,
  EXPERT_FIT_GROUP_WEIGHTS,
  type ExpertFit,
  type FitFactor,
  grade,
  type GroupWeights,
} from './expert-fit-grade.js';
import { writtenAlternatives } from './expert-fit-titles.js';

/**
 * The evidence check of a position's candidates: what is put to the model as
 * the position's requirements, and what its outcomes add up to. The model
 * finds and quotes; the score is computed here, by the weights of the fit.
 */

/** What of a position the check asks about, as its reading stated it. */
export interface EvidencePosition {
  readonly title: string;
  readonly generalExperienceYears: number | null;
  readonly specificExperienceYears: number | null;
  readonly specificExperience: string | null;
  readonly similarAssignments: number | null;
  readonly similarAssignmentYears: number | null;
  readonly education: string | null;
  readonly minimumQualifications: string | null;
  readonly languageRequirements: string | null;
}

export interface EvidenceRequirementText {
  readonly id: EvidenceRequirementId;
  readonly text: string;
}

const years = (count: number): string => (count === 1 ? '1 year' : `${count} years`);

function inSpecialty(position: EvidencePosition): string | null {
  const { specificExperienceYears: asked, specificExperience: what } = position;
  if (asked === null && what === null) {
    return null;
  }
  const lead =
    asked === null ? 'Experience in the specialty' : `At least ${years(asked)} in the specialty`;
  return what === null ? `${lead} of this position.` : `${lead}: ${what}`;
}

function similar(position: EvidencePosition): string | null {
  if (position.similarAssignments === null) {
    return null;
  }
  const count =
    position.similarAssignments === 1
      ? 'At least one similar assignment'
      : `At least ${position.similarAssignments} similar assignments`;
  // A title that names several ("Team Leader / Senior Highway Engineer") leaves
  // "this role" open: read one way an engagement under any of them counts, read
  // another only one under the first does, and two profiles of one position get
  // two measures. The fit's own reading is said outright: either fills the seat.
  const titles = writtenAlternatives(position.title);
  const held =
    titles.length > 1
      ? `held under any one of these titles or another title for the same job (${titles.join('; ')})`
      : 'held in this role';
  return position.similarAssignmentYears === null
    ? `${count} ${held}.`
    : `${count} ${held}, each of at least ${years(position.similarAssignmentYears)}.`;
}

/**
 * The requirements of a position as the model is asked about them: the role
 * always, then whatever the document states, in the document's own words
 * where it has them. Its summary of the minimum qualifications is asked only
 * where it states neither the education nor the specialty apart.
 */
export function evidenceRequirements(position: EvidencePosition): EvidenceRequirementText[] {
  const summary =
    position.education === null && position.specificExperience === null
      ? position.minimumQualifications
      : null;
  const asked: readonly (readonly [EvidenceRequirementId, string | null])[] = [
    ['role', `Works or has worked in the role the position names: ${position.title}`],
    ['specific', inSpecialty(position)],
    ['similar', similar(position)],
    [
      'experience',
      position.generalExperienceYears === null
        ? null
        : `At least ${years(position.generalExperienceYears)} of professional experience overall.`,
    ],
    ['education', position.education === null ? null : `Education: ${position.education}`],
    [
      'languages',
      position.languageRequirements === null
        ? null
        : `Languages and regional experience: ${position.languageRequirements}`,
    ],
    ['qualifications', summary === null ? null : `Minimum qualifications: ${summary}`],
  ];
  return asked.flatMap(([id, text]) => (text === null ? [] : [{ id, text }]));
}

/**
 * A short key of the requirements' wording (FNV-1a, not a secret): a check
 * made for another wording — the position re-read, or these sentences
 * changed — is not shown for this one.
 */
export function evidenceRequirementsKey(requirements: readonly EvidenceRequirementText[]): string {
  const text = requirements.map((entry) => `${entry.id}\u0000${entry.text}`).join('\u0001');
  let hash = 0x81_1c_9d_c5;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01_00_01_93);
  }
  return `v1-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/** The factor of the fit each requirement is weighed as. */
const WEIGHED_AS: Readonly<Record<EvidenceRequirementId, FitFactor>> = {
  role: 'title',
  specific: 'specific',
  similar: 'similar',
  experience: 'experience',
  education: 'education',
  languages: 'languages',
  qualifications: 'education',
};

/** Part of a requirement shown counts for half of it: the model gives no measure of how much. */
const PARTIAL_CREDIT = 0.5;

/**
 * What a check's outcomes add up to, by the rules of the fit: the score over
 * what the profile says anything about, held at the cap when a requirement
 * is shown unmet, and the rank over everything asked.
 */
export function gradeEvidence(
  items: readonly { readonly requirement: EvidenceRequirementId; readonly outcome: MatchOutcome }[],
  weights: GroupWeights = EXPERT_FIT_GROUP_WEIGHTS,
): Pick<ExpertFit, 'score' | 'coverage' | 'evidence'> {
  const { score, coverage, evidence } = grade(
    items.map((item) =>
      assess(
        WEIGHED_AS[item.requirement],
        item.outcome,
        item.outcome === 'partial' ? { credit: PARTIAL_CREDIT } : {},
      ),
    ),
    weights,
  );
  return { score, coverage, evidence };
}
