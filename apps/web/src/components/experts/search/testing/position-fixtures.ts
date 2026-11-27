import {
  EMPTY_POSITION_PROFILE,
  type ExpertDirectoryCard,
  type ExpertSearchPosition,
  type MatchFactor,
  type MatchFactorResult,
  type MatchOutcome,
} from '@pintell/contracts';

/** One checked factor; override what a test is about. */
export const checked = (
  factor: MatchFactor,
  outcome: MatchOutcome,
  details: Partial<MatchFactorResult> = {},
): MatchFactorResult => ({
  factor,
  outcome,
  preferred: false,
  asked: null,
  held: null,
  evidence: null,
  ...details,
});

export const EXPERT: ExpertDirectoryCard = {
  id: 'e1',
  fullName: 'Dilnoza Rahimova',
  photoUrl: null,
  briefInfo: 'Team Leader, road supervision',
  category: null,
  roles: [],
  experienceYears: 18,
  updatedAt: '2026-09-01T00:00:00.000Z',
  jobs: [],
  skills: [],
  languages: [],
  latestJob: null,
  degree: null,
  linkedinUrl: 'https://www.linkedin.com/in/dilnoza',
};

export const POSITION: ExpertSearchPosition = {
  id: 'p1',
  title: 'Team Leader/Engineer’s Representative',
  count: 1,
  isMandatory: true,
  minimumQualifications: null,
  personMonths: 22.5,
  assessment: null,
  ...EMPTY_POSITION_PROFILE,
  code: 'K-1',
  isKeyExpert: true,
  isTeamLeader: true,
  maxPoints: 30,
  generalExperienceYears: 15,
  specificExperienceYears: 10,
  similarAssignments: 2,
  similarAssignmentYears: 2,
  education: 'MSc in Civil Engineering',
  languageRequirements: 'Fluent English',
  evidenceQuote: 'Position K-1: Team Leader/Engineer’s Representative [30]',
  scanCheck: null,
  seat: {
    id: 'cat_1',
    slug: 'team-leader-project-manager',
    name: { en: 'Team Leader / Project Manager', uz: '', ru: '' },
  },
  candidates: 137,
  matches: [
    {
      expert: EXPERT,
      score: 100,
      coverage: 0.6,
      factors: [
        checked('seat', 'met'),
        checked('title', 'met', { evidence: 'Team Leader, road supervision' }),
        checked('specific', 'partial', { asked: 10, held: 7 }),
        checked('similar', 'met', { asked: 2, held: 3 }),
        checked('experience', 'met'),
        checked('education', 'unknown'),
        checked('languages', 'met', { preferred: true, evidence: 'Russian' }),
      ],
      evidence: null,
    },
    {
      expert: { ...EXPERT, id: 'e2', fullName: 'Adam Headline', experienceYears: null },
      score: 0,
      coverage: 0,
      factors: [checked('seat', 'met'), checked('title', 'unknown')],
      evidence: null,
    },
  ],
  evidenceCheck: { state: 'idle', failureCode: null },
};
