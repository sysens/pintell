import { expertCollectionsEn, expertProfileEn, expertRecordFieldsEn } from './expert.en.js';

/** The vendor profile editor of apps/web. */
export const webProfileEn = {
  meta: {
    title: 'Company profile',
    description:
      'What your organization declares about itself; every eligibility check is computed from it.',
    lead: 'Every eligibility check is computed from this profile. Leave a field empty when you do not know it: an empty field is a question, never a “no”.',
  },
  readOnly:
    'Only an administrator of your organization can change the profile. You can read it here.',
  saved: 'The profile was saved.',
  unsaved: 'You have unsaved changes.',
  basics: {
    title: 'Organization',
    name: 'Name',
    nameRequired: 'Enter the organization’s name.',
    kind: 'Type of organization',
    kindPlaceholder: 'Choose a type',
    kindRequired: 'Choose the type of organization.',
    country: 'Country of registration',
    countryPlaceholder: 'Not specified',
    sectors: 'Sectors you work in (up to {max})',
    countries: 'Countries you have worked in or can work in (chosen: {count})',
    countriesFilter: 'Find a country',
  },
  scalars: {
    title: 'Financial and legal standing',
    hint: 'Amounts need a currency: a figure without one cannot be compared with a threshold and stays “not established”.',
    bidSecurityHint:
      'The largest bid security (a bank guarantee or deposit) you can post for one tender. Tenders that ask for more show as not met.',
  },
  field: {
    amountPlaceholder: 'Amount',
    currency: 'Currency of {field}',
    currencyPlaceholder: 'Currency',
    issue: {
      amount: 'Enter an amount in digits, with at most two decimals (for example 2500000).',
      currency: 'Choose the currency of this amount.',
      number: 'Enter a number in digits.',
      year: 'Enter a four-digit year.',
      flag: 'Choose yes, no or not answered.',
    },
    notDeclared: 'Not declared',
  },
  collections: {
    stateLegend: 'What you declare about: {collection}',
    state: {
      undeclared: 'Not declared yet',
      none: 'We have none',
      rows: 'We have these',
    },
    rowsRequired: 'Add at least one record, or choose “We have none”.',
    row: 'Record {number}',
    removeRow: 'Remove record {number}',
    addRow: 'Add a record',
    contracts: {
      title: 'Completed contracts',
      hint: 'Contracts that count as similar experience: value, year and whether an IFI financed them.',
    },
    experts: {
      title: 'Key experts',
      hint: 'People you can propose for key positions.',
    },
    certificates: {
      title: 'Certificates',
      hint: 'Quality, environmental and professional certificates the organization holds.',
    },
    equipment: {
      title: 'Equipment',
      hint: 'Machinery and equipment you own or can lease.',
    },
    ...expertCollectionsEn,
  },
  recordField: {
    contracts: {
      description: 'Description',
      client: 'Client',
      country: 'Country',
      sector: 'Sector',
      value: 'Contract value',
      completed_year: 'Year completed',
      successfully_completed: 'Completed successfully',
      funded_by_ifi: 'Financed by an IFI',
    },
    experts: {
      name: 'Name',
      role: 'Role',
      years_experience: 'Years of experience',
      degree: 'Degree',
    },
    certificates: {
      name: 'Certificate',
      issuer: 'Issued by',
      issued_year: 'Year issued',
      valid_until_year: 'Valid until (year)',
    },
    equipment: {
      name: 'Item',
      quantity: 'Quantity',
      owned: 'Owned (not leased)',
    },
    ...expertRecordFieldsEn,
  },
  consent: {
    title: 'Before the first save',
    body: 'What you enter here is stored for your organization and used only to check tenders against it. Other vendors never see it. Operators may read it to resolve a support request.',
    accept: 'Agree and save',
  },
  guard: {
    title: 'Leave without saving?',
    body: 'Your changes to the profile have not been saved and will be lost.',
    stay: 'Stay and save',
    leave: 'Leave without saving',
  },
  allSaved: 'All changes are saved.',
  discard: 'Discard changes',
  ...expertProfileEn,
  nav: {
    label: 'Profile sections',
    declared: '{declared} of {total} declared',
    records: '{count, plural, one {# record} other {# records}}',
    sections: '{done} of {total} sections answered',
  },
} as const;
