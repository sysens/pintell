import type { PartnerRelationship } from '@pintell/contracts';

/** How the firm knows a partner (M3 H3). */
const relationshipEn = {
  past_jv: 'Past JV partner',
  prospective: 'Prospective partner',
  subconsultant: 'Subconsultant',
} as const satisfies Readonly<Record<PartnerRelationship, string>>;

/**
 * M3 section H (the firms an organization would bid with, read by the JV
 * simulation) and §5's sanctions screening, which is informational only:
 * a close name is for review and the declaration stays the firm's own.
 */
export const partnersProfileEn = {
  partners: {
    title: 'JV partners',
    lead: 'Firms you would bid with. Describe each in the same terms as your own profile: a tender’s compliance page can then show whether a joint venture with it would qualify.',
    readOnly: 'Only an administrator of your organization can add or change partners.',
    empty: 'No partners yet. Add a firm you have worked with or would bid with.',
    add: 'Add a partner',
    count: '{count} of {max} partners',
    limit: 'You can keep up to {max} partners; delete one to add another.',
    relationship: relationshipEn,
    summary:
      '{projects, plural, =0 {No projects} one {# project} other {# projects}} · {years, plural, =0 {no turnover years} one {# turnover year} other {# turnover years}}',
    noCountry: 'Country not stated',
    updated: 'Updated {date}',
    view: 'Open {name}',
    edit: 'Edit {name}',
    remove: 'Delete {name}',
    removeTitle: 'Delete {name}?',
    removeBody:
      'Everything you entered about this partner is deleted, and tender pages stop offering it for a joint-venture simulation.',
    removeConfirm: 'Delete the partner',
    removed: 'The partner was deleted.',
    saved: 'The partner was saved.',
    form: {
      addTitle: 'Add a JV partner',
      lead: 'Describe the partner in your own profile’s terms. A fact counts as verified only when a document in your evidence store backs it; otherwise it stays a claim.',
      name: 'Partner’s name',
      nameRequired: 'Enter the partner’s name.',
      country: 'Country of registration',
      countryPlaceholder: 'Not specified',
      relationship: 'How you know the partner',
      capability: 'What the partner brings',
      capabilityLead:
        'Fill in what the tenders you bid on ask for. Turnover by year and projects matter most for a joint venture.',
      saveIssues: 'The partner was not saved. Correct the fields below and save again:',
      invalid: 'Some fields need correcting: they are marked below.',
      save: 'Save the partner',
    },
  },
  screening: {
    title: 'Sanctions screening',
    lead: 'Every week and after each profile save, your firm’s names are compared with the development banks’ debarment lists.',
    notYet: 'Not screened yet. The screening runs weekly and after a profile save.',
    clear: 'No close name found',
    clearBody: 'None of your firm’s names came close to a name on the lists.',
    possible: 'Possible match — please review',
    possibleBody:
      'A listed name resembles one of your firm’s names. A possible match is not a finding: names are spelled differently in Latin and Cyrillic, so a person has to compare them.',
    checkedAt: 'Checked {date}',
    sources: 'Lists read: {sources}',
    matches: 'Names to review',
    match: {
      listed: 'Listed name',
      yours: 'Your name it resembled',
      score: 'Similarity',
      sanctionedBy: 'Sanctioned by',
      nationality: 'Nationality',
      until: 'Until',
      ongoing: 'Ongoing',
      source: 'List',
      notStated: 'Not stated',
    },
    responsibility:
      'Informational only. The debarment declaration below remains your firm’s own responsibility.',
  },
} as const;
