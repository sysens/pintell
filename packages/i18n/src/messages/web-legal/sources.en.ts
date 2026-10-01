/** Data sources page and the wording shared by all legal pages. */
export const legalSourcesEn = {
  shared: {
    updated: 'Last updated {date}',
    contents: 'On this page',
    contact: 'Contact',
  },
  sources: {
    metaTitle: 'Data sources',
    metaDescription:
      'The publishers Pintell mirrors notices from, their licences, how fresh the data is and what Pintell adds to it.',
    title: 'Data sources',
    intro:
      'Pintell mirrors notices from the publishers below. Every notice page links to its original, so any detail can be checked at the source.',
    worldbankTitle: 'World Bank Group',
    worldbankBody:
      'Procurement notices, projects and project documents from the World Bank’s public APIs and project pages, used under the Creative Commons Attribution 4.0 licence (CC BY 4.0).',
    adbTitle: 'Asian Development Bank',
    adbBody:
      'Consulting services recruitment notices and procurement notices published on adb.org, used under the ADB terms of use.',
    ebrdTitle: 'European Bank for Reconstruction and Development',
    ebrdBody: 'Notices published on the EBRD Client E-Procurement Portal (ECEPP).',
    freshnessTitle: 'How fresh the data is',
    freshnessBody:
      'Each publisher is checked for updates every five minutes. The table shows the current state of the mirror.',
    tableCaption: 'Current state of each source',
    source: 'Source',
    notices: 'Notices',
    open: 'Open',
    lastSync: 'Last synchronised',
    lastRun: 'Last run',
    never: 'Not yet',
    unavailable: 'The current figures are unavailable right now.',
    addedTitle: 'What Pintell adds',
    addedBody:
      'A sector for each notice, deadlines resolved to an exact moment where the notice allows it, contacts gathered from the notice text, and qualification requirements read with a quote from their source. Everything produced automatically is labelled as such.',
    correctionsTitle: 'Corrections',
    correctionsBody:
      'If a notice is shown incorrectly or a contact should be removed, tell us and include the notice address.',
    correctionsContact: 'Write to {email}.',
  },
} as const;
