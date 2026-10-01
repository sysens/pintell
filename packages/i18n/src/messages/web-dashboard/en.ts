/** The member's dashboard of apps/web: one page per account type. */
export const webDashboardEn = {
  meta: {
    title: 'Dashboard',
    description:
      'Your account at a glance: its status, your profile, recommended tenders, saved searches and notifications.',
  },
  eyebrow: 'My workspace',
  company: {
    lead: 'Your organization at a glance: its review status, how complete its profile is and what needs your attention.',
    profileTitle: 'Company profile',
    profileAction: 'Open the company profile',
    membersTitle: 'Members',
    members: '{count, plural, one {# member} other {# members}}',
    membersUnavailable: 'The member count is not available right now.',
    membersAction: 'Manage members',
    recommendationsTitle: 'Recommended tenders',
    recommendationsEmpty:
      'No open tender matches the profile yet. A fuller profile finds more matches.',
  },
  expert: {
    lead: 'Your expert account at a glance: its review status, how complete your profile is and assignments for individual consultants.',
    profileTitle: 'Expert profile',
    profileAction: 'Open your expert profile',
    recommendationsTitle: 'Assignments for individual consultants',
    recommendationsEmpty:
      'No open assignment for individual consultants matches your profile yet. A fuller profile finds more matches.',
  },
  account: {
    title: 'Account',
    type: 'Account type',
    status: 'Status',
    plan: 'Plan',
    role: 'Your role',
    since: 'Registered',
  },
  completeness: {
    label: 'Profile completeness',
    percent: '{percent}% complete',
    sections: '{done} of {total} sections answered',
    notSaved: 'Nothing is declared yet, so eligibility checks cannot tell whether you qualify.',
    saved: 'Last saved {date}',
    unavailable: 'The profile could not be loaded right now.',
  },
  recommendations: {
    viewAll: 'All recommendations',
    score: 'Match {score} of 100',
    deadline: 'Deadline {date}',
    unavailable: 'Recommendations could not be loaded right now.',
  },
  savedSearches: {
    title: 'Saved searches',
    count:
      '{count, plural, =0 {No saved searches yet} one {# saved search} other {# saved searches}}',
    newMatches: '{count, plural, one {# new match} other {# new matches}}',
    empty: 'Save a tender search to hear about new matches as they appear.',
    viewAll: 'Manage saved searches',
    unavailable: 'Saved searches could not be loaded right now.',
  },
  notifications: {
    title: 'Notifications',
    unread: '{count, plural, =0 {Nothing unread} one {# unread} other {# unread}}',
    viewAll: 'All notifications',
    unavailable: 'Notifications could not be loaded right now.',
  },
} as const;
