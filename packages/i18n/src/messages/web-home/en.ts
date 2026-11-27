/** The public landing page of apps/web. */
export const webHomeEn = {
  meta: {
    title: 'Tenders from international development banks',
    description:
      'Open procurement notices from the multilateral development banks, deadlines in the borrower’s time zone, and an eligibility check that quotes its sources.',
  },
  hero: {
    live: 'Synchronised {time}',
    title: 'Development bank tenders in one place',
    lead: 'Find open tenders, see what each one requires and check whether your company qualifies, with the source quoted for every requirement.',
    searchLabel: 'Search tenders',
    searchPlaceholder: 'Title, project, country or reference number…',
    searchSubmit: 'Search',
    browseAll: 'Browse all tenders',
    scopesLabel: 'Open tenders by sector',
    focusScope: 'Focus region',
    figuresLabel: 'The mirror today',
  },
  stats: {
    title: 'The mirror today',
    openNotices: 'Open tenders',
    closingToday: 'Closing today',
    countries: 'Countries',
    totalNotices: 'Notices mirrored',
    since: 'since {year}',
    updated: 'Updated {time}',
    unavailable: 'Live figures are unavailable right now.',
  },
  latest: {
    title: 'Find information relevant to you',
    lead: 'The newest open calls for individual consultants and tenders for organisations.',
    forecast: 'Procurement forecast',
    jobs: 'Latest jobs',
    tenders: 'Latest tenders',
    viewAll: 'View all',
    jobsEmpty: 'No open calls for consultants right now.',
    tendersEmpty: 'No open tenders right now.',
    unavailable: 'This list could not be loaded.',
    today: 'today',
    yesterday: 'yesterday',
  },
  sources: {
    title: 'Where the data comes from',
    lead: 'Notices come from the development banks’ own public procurement portals and are checked for updates every five minutes.',
    disclaimer:
      'Pintell mirrors public notices and is not affiliated with or endorsed by the banks that publish them. Always confirm details at the source before you bid.',
    connected: 'Sources connected',
    openNow: 'Open now',
    lastSyncLabel: 'Last synchronised',
    never: 'Not synchronised yet',
    details: 'Data sources and licences',
  },
  steps: {
    title: 'How it works',
    lead: 'From the first search to the bid decision, every step works on the same tender record.',
    step: 'Step {number}',
    findTitle: 'Find',
    findBody:
      'Filter open tenders by country, bank, sector and deadline, or save a search and receive alerts.',
    monitorTitle: 'Monitor',
    monitorBody:
      'Saved searches tell you when a new tender matches. Deadlines are pinned to the borrower’s time zone and counted down.',
    checkTitle: 'Check',
    checkBody:
      'Run the eligibility check against your company profile. Missing documents and unmet thresholds are listed with their sources.',
    decideTitle: 'Decide',
    decideBody:
      'Review past winners of similar contracts and possible joint-venture partners before you commit to a bid.',
  },
  capabilities: {
    title: 'What you can do with Pintell',
    lead: 'Built for bid teams at consulting firms, contractors and suppliers.',
    searchTitle: 'Search every open tender',
    searchBody:
      'Filter notices by country, bank, sector, procurement method and deadline. The page address keeps every filter, so a search can be bookmarked or shared.',
    deadlinesTitle: 'Deadlines you can rely on',
    deadlinesBody:
      'Each deadline is pinned to an exact moment in the borrower’s time zone and counted down. Where a notice gives no time, the page says so.',
    complianceTitle: 'Eligibility check with quotes',
    complianceBody:
      'Qualification requirements are read from the notice and its documents and compared with your company profile. Every verdict carries the sentence it came from.',
    alertsTitle: 'Saved searches and alerts',
    alertsBody:
      'Save any search and Pintell notifies you when a new tender matches it, so nothing relevant is missed between visits.',
    competitorsTitle: 'Competitor intelligence',
    competitorsBody:
      'Contract awards show who won, who else was evaluated and who was rejected, by company, country and sector.',
    chatTitle: 'Questions answered from the archive',
    chatBody:
      'Ask about notices, projects and documents in plain language. Each answer cites the passages it was built from.',
  },
  countries: {
    title: 'Focus countries',
    lead: 'Open tenders in the focus region, by country of the borrower.',
    open: '{count, plural, one {# open tender} other {# open tenders}}',
    none: 'No open tenders',
    viewAll: 'All open tenders in the focus region',
  },
  cta: {
    title: 'Put your company profile to work',
    body: 'Register your organization. An operator confirms each new organization; after that the eligibility check, contacts and documents open for your whole team.',
    register: 'Register',
    pricing: 'See pricing',
  },
  /** What a visitor without a session sees instead of the site while it is closed (`SITE_CLOSED`). */
  gate: {
    metaTitle: 'Procurement intelligence for IFI-funded projects',
    title: 'Welcome to Pintell',
    intro:
      'Pintell is a procurement intelligence platform for companies pursuing IFI-funded projects — in the CIS region, or from the CIS into overseas markets.',
    solveTitle: 'What we solve:',
    opportunitiesTitle: 'More opportunities',
    opportunitiesBody: 'broader coverage than DevelopmentAid and similar aggregators',
    bidsTitle: 'Smarter bids',
    bidsBody: 'in-depth project intelligence before you send an LOI',
    peopleTitle: 'The right people',
    peopleBody: 'key experts matched to your RFP requirements',
    status:
      'We’re currently in build phase, working with a limited group of pilot companies. Pilot partners get locked-in pricing and priority expert matching after launch.',
    interested: 'Interested? Leave your email below and we’ll be in touch.',
    form: {
      label: 'Contact form',
      name: 'Name',
      email: 'Email',
      message: 'Description',
      messageHint: 'Optional: your company and what you are looking for.',
      trap: 'Leave this field empty',
      submit: 'Send',
      sending: 'Sending…',
      nameRequired: 'Enter your name.',
      emailInvalid: 'Enter a valid email address.',
      failed: 'The message could not be sent. Please try again.',
      throttled: 'Too many messages were sent from your network. Please try again later.',
      sentTitle: 'Thank you, your message has been sent.',
      sentBody: 'We’ll be in touch at the address you left.',
    },
  },
} as const;
