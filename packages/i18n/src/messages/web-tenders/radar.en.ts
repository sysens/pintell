/** The risk radar block of the tender page (docs/RADAR.md). */
export const tenderRadarEn = {
  radar: {
    title: 'Risk signals',
    description:
      'This notice, its award, the buyer’s record and the project’s health, checked against the Bank’s rules and the published facts. A signal is a question to ask before bidding, not proof of wrongdoing.',
    projectChecksPending:
      'The buyer’s record and the project’s health are not checked under the current rules yet: those checks are missing below, not clean.',
    pending:
      'The radar has not run on this notice yet. It runs within a day of the notice reaching Pintell.',
    none: 'No signals: every check that could run found nothing.',
    summary: 'Signals by level',
    columns: {
      level: 'Level',
      check: 'Check',
      found: 'What was found',
      basis: 'Basis',
    },
    scopeCount: '{count, plural, =0 {no signals} one {# signal} other {# signals}}',
    evidence: '{count, plural, one {Source text} other {Source texts ({count})}}',
    openSource: 'Open the source',
    page: 'page {page}',
    clear: '{count, plural, one {# check found nothing} other {# checks found nothing}}',
    notChecked: '{count, plural, one {# check could not run} other {# checks could not run}}',
    more: '{count, plural, one {# more finding not shown} other {# more findings not shown}}',
    computed: 'Computed {date}, rules version {version}',
    compared: 'Compared {notices} notices and {awards} awards of the project',
    sanctionsAsOf: 'Debarment list of {date}',
    isr: 'Implementation report no. {sequence} of {date}',
    millions: '{currency, select, USD {US$ {amount} m} other {{currency} {amount} m}}',
    noValue: '—',
    company: {
      title: 'Risk signals',
      description:
        'The firm’s name against the debarment list, and the awards it took part in that the radar flagged. A signal is a question to ask, not proof of wrongdoing.',
      sanctionsTitle: 'Debarment list',
      sanctionsNone: 'The name is not on the list as of {date}.',
      noList: 'The debarment list is not loaded.',
      active: 'Listed today',
      ended: 'Ended',
      barsBank: 'Bars World Bank tenders.',
      notEstablished: 'Whether it bars World Bank tenders is not established.',
      similar: 'A similar name: a person must confirm it is the same firm.',
      otherCountry: 'Listed under another country.',
      awardsTitle: 'Flagged awards',
      awardsSummary:
        '{checked, plural, one {The radar read # award of this firm} other {The radar read # awards of this firm}}; {flagged, plural, =0 {none was flagged} one {# was flagged} other {# were flagged}}.',
      awardsNotRead: 'The radar has not read this firm’s World Bank awards yet.',
    },
    projectDescription:
      'The buyer’s procurement record and the project’s health, checked against the Bank’s rules, its country peers and the project’s own reports. A signal is a question to ask before bidding, not proof of wrongdoing.',
    projectPending:
      'The radar has not run on this project yet. It runs daily over every World Bank project.',
    period: '{from} to {until}',
    periodOpen: 'since {from}, no end date',
  },
} as const;
