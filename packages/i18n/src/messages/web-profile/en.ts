import { profileRecordLabelsEn, profileScalarLabelsEn } from '../profile-fields/en.js';
import { evidenceProfileEn } from './evidence.en.js';
import { expertCollectionsEn, expertProfileEn, expertRecordFieldsEn } from './expert.en.js';
import { partnerScreeningProfileEn } from './partner-screening.en.js';
import { partnersProfileEn } from './partners.en.js';
import { companyCollectionsEn, profileSectionsEn } from './sections.en.js';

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
    sectors: 'Tender categories you work in (up to {max})',
    countries: 'Countries you have worked in or can work in (chosen: {count})',
    countriesFilter: 'Find a country',
  },
  ...profileSectionsEn,
  scalarField: profileScalarLabelsEn,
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
      date: 'Enter a date as YYYY-MM-DD.',
      code: 'Choose a value from the list.',
      unknown_code: 'Choose a value from the list: free text cannot be matched with a criterion.',
      unknown_evidence: 'A chosen document is no longer stored. Choose another one.',
      duplicate_contract: 'This contract number is already entered for another project.',
      wrong_type: 'This value is not of the kind the field holds; enter it again.',
    },
    notDeclared: 'Not declared',
    listHint: 'One entry per line.',
    chosen: '{count, plural, =0 {Nothing chosen} one {# chosen} other {# chosen}}',
    filter: 'Find in the list',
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
    ...companyCollectionsEn,
    ...expertCollectionsEn,
  },
  recordField: {
    ...profileRecordLabelsEn,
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
  ...evidenceProfileEn,
  ...partnersProfileEn,
  ...partnerScreeningProfileEn,
  ...expertProfileEn,
  nav: {
    label: 'Profile sections',
    declared: '{declared} of {total} declared',
    records: '{count, plural, one {# record} other {# records}}',
    sections: '{done} of {total} sections answered',
    documents: '{count, plural, =0 {No documents yet} one {# document} other {# documents}}',
  },
} as const;
