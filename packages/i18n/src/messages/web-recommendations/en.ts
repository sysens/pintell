/** Recommended tenders of apps/web. */
export const webRecommendationsEn = {
  title: 'Recommended tenders',
  lead: 'Open tenders ranked by how well they match your company profile, with the reasons behind each score.',
  improve: 'Complete your profile for better matches',
  floorLabel: 'Minimum match',
  floorAny: 'Any',
  floor: '{score}+',
  emptyTitle: 'No recommendations yet',
  emptyBody:
    'Add your sectors, countries and experience to the company profile, or lower the minimum match.',
  scoreLabel: 'Match score {score} out of 100',
  gate: {
    pass: 'Mandatory requirements met',
    fail: 'A mandatory requirement is not met',
    unknown: 'Mandatory requirements not established',
  },
  reasons: 'Top reasons',
  reasonsLoading: 'Loading the reasons…',
  reasonsFailed: 'The reasons could not be loaded.',
  check: 'Check eligibility',
  scoreTitle: 'Match',
  count: '{count, plural, one {# recommended tender} other {# recommended tenders}}',
} as const;
