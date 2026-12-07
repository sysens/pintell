/** Tender list: the feed, archive and named views, their figures, the archive import and project filters. */
export const tenderFeedEn = {
  modes: {
    focus: {
      title: 'Tenders',
      lead: 'Tenders of the international banks and donors in every country. The list opens on those still open for bids; tick “Closed” under Status to see the others. The page address keeps every filter, so a search can be bookmarked or shared.',
      metaTitle: 'Tenders',
      metaDescription:
        'Search open and archived procurement notices from the World Bank, ADB and EBRD by country, sector, bank and deadline.',
    },
    archive: {
      title: 'Tenders',
      lead: 'Every mirrored notice, open or closed, from every country the banks publish. The page address keeps every filter.',
      metaTitle: 'Tender archive',
      metaDescription:
        'Every mirrored procurement notice from the World Bank, ADB and EBRD, open or closed, searchable by country, sector, bank and deadline.',
    },
    forecasting: {
      title: 'Forecasting',
      lead: 'Work that is coming: notices announced but not open for submissions yet, and procurement expected from projects the banks are preparing. Plan a bid before the call is published.',
      metaTitle: 'Procurement forecasting',
      metaDescription:
        'Upcoming World Bank, ADB and EBRD procurement: announced notices and projects in preparation, before the call for submissions opens.',
    },
    job_board: {
      title: 'Job board',
      lead: 'Open calls for individual consultants, soonest deadline first.',
      metaTitle: 'Consultant job board',
      metaDescription:
        'Open World Bank, ADB and EBRD assignments for individual consultants, sorted by deadline.',
    },
  },
  feed: {
    modeLabel: 'Which tenders to list',
    tendersMode: 'Tenders',
    focusMode: 'Open opportunities',
    archiveMode: 'Whole archive',
    forecastingMode: 'Forecasting',
    jobBoardMode: 'Job board',
    flagsLabel: 'Focus countries',
    flagCount: '{country}: {count, plural, one {# open tender} other {# open tenders}}',
    emptyFocus:
      'No open tender matches. Tick “Closed” under Status to search the closed ones as well.',
    showArchive: 'Search the closed ones too',
  },
  stats: {
    label: 'Figures',
    openOpportunities: 'Open opportunities',
    closingToday: 'Closing today',
    countries: 'Countries',
    categorised: 'Categorised',
    categorisedHint: 'Share placed in a sector',
    latestNotice: 'Latest notice',
    noticesMirrored: 'Notices mirrored',
    currentlyOpen: 'Currently open',
    countriesRegions: 'Countries and regions',
    archiveBackTo: 'Archive back to',
    none: '—',
  },
  archive: {
    label: 'Archive import progress',
    importing:
      'Importing the historical archive: {percent}% ({done} of {total, plural, one {# part} other {# parts}})',
    storedOf: '{stored} of {total} notices stored',
    stored: '{stored} notices stored',
  },
  projectFilters: {
    title: 'Parent project',
    teamLead: 'Bank team lead',
    teamLeadHint: 'Part of a name',
    agency: 'Implementing agency',
    status: 'Project status',
    statusAny: 'Any status',
    amountMin: 'Financing from, USD',
    amountMax: 'Financing to, USD',
    hasProject: 'Only tenders whose project is mirrored',
    hasDeadline: 'Only tenders with a published deadline',
    invalidAmount:
      'Enter the financing in whole US dollars; the upper bound cannot be below the lower one.',
  },
} as const;
