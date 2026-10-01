/** The search page of apps/web. */
export const webSearchEn = {
  meta: {
    title: 'Search the archive',
    description: 'Find passages in tender notices, their documents and contract awards.',
    lead: 'Search by meaning and by keyword across notices, tender documents and awards. Open a result to read it in its source.',
  },
  form: {
    label: 'What are you looking for?',
    placeholder: 'For example: turnover requirement for road construction in Kyrgyzstan',
    category: 'Sector',
    anyCategory: 'All sectors',
    subcategory: 'Consulting field',
    anySubcategory: 'All consulting fields',
    sourceType: 'Found in',
    anySourceType: 'Notices, documents and awards',
    submit: 'Search',
    tooShort: 'Type at least two characters.',
  },
  results: {
    label: 'Search results',
    count: '{count, plural, one {# result} other {# results}} in {ms} ms',
    idleTitle: 'Search notices, documents and awards',
    idleBody: 'Results show the passage that matched; open one to read it where it stands.',
    noneTitle: 'Nothing found',
    noneBody: 'Try other words or a wider sector.',
    failed: 'The search could not be completed.',
  },
  result: {
    page: 'page {page}',
    read: 'Read in the source',
    openTender: 'Open the tender',
    openList: 'Open the tender list',
  },
} as const;
