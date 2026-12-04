/**
 * Any firm's name (a JV partner, a subcontractor, a rival) against the debarment
 * lists, as the risk radar screens a tender's bidders (docs/RADAR.md). A
 * similar name is always a question for a person, never a debarment.
 */
export const partnerScreeningProfileEn = {
  partnerScreening: {
    title: 'Partners and competitors on the debarment lists',
    lead: 'Any firm, a JV partner, a subcontractor or a rival, against the World Bank’s own debarment list and the IDB’s, which carries the other banks’ cross-debarments: the same check the risk radar runs on a tender’s bidders.',
    saved: 'Your saved partners',
    savedEmpty: 'No saved partners yet.',
    typed: 'Check other names',
    label: 'Firm names, one per line (up to {max})',
    submit: 'Check the names',
    checking: 'Checking…',
    invalid:
      'Enter 1 to {max} names, one per line, each 2 to 200 characters: letters, digits, spaces and . , & ’ " ( ) / + - only.',
    asOf: 'Debarment lists of {date}, the older list’s date',
    notChecked: 'Not checked: {reason} No name is cleared until the lists are current again.',
    columns: {
      name: 'Name checked',
      match: 'Match',
      listed: 'Listed firm',
      list: 'List',
      period: 'Since or until',
      link: 'Source',
    },
    exact: 'Same name',
    similar: 'Similar name: needs a human check',
    none: 'Not on the lists',
    tooShort: 'Too short to check',
    list: '{source, select, worldbank {World Bank} idb {IDB} other {{source}}}',
    period: '{from} to {until}',
    periodOpen: 'since {from}, no end date',
    active: 'Listed today.',
    ended: 'Ended.',
    otherCountry: 'Listed under another country.',
    open: 'Open the list',
    note: 'A similar name is not a debarment: compare the address, registration number and owners before you conclude anything. A same name can still be another firm.',
  },
} as const;
