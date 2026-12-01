/** The risk radar block of the tender page (docs/RADAR.md). */
export const tenderRadarEn = {
  radar: {
    title: 'Risk signals',
    description:
      'This notice, its award, the buyer’s record and the project’s health, checked against the Bank’s rules and the published facts. A signal is a question to ask before bidding, not proof of wrongdoing.',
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
    millions: 'US$ {amount} m',
    noValue: '—',
    period: '{from} to {until}',
    periodOpen: 'since {from}, no end date',
  },
} as const;
