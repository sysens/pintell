import { profileRecordLabelsEn, profileScalarLabelsEn } from '../profile-fields/en.js';

/** The organization's declared profile, read-only on its detail page. */
export const vendorProfileEn = {
  vendorProfile: {
    title: 'Declared profile',
    description:
      'What the organization declares about itself on the web; its eligibility checks are computed from it. Only the vendor changes it.',
    notSaved: 'The organization has not saved its profile yet, so nothing is declared.',
    declared:
      '{values} of {valueTotal} values and {collections} of {collectionTotal} record types declared',
    saved: 'Last saved',
    savedBy: '{time} by {name}',
    consented: 'Agreed to storage',
    notConsented: 'Not yet',
    kind: 'Type of organization',
    country: 'Country of registration',
    sectors: 'Sectors',
    countries: 'Countries of work',
    noneChosen: 'None chosen',
    otherValues: 'Other declared values',
    undeclared: 'Not declared',
    declaredNone: 'Declared: none',
    records: '{count, plural, one {# record} other {# records}}',
    documents: '{count, plural, one {# evidence document} other {# evidence documents}}',
    money: '{amount} {currency}',
    yes: 'Yes',
    no: 'No',
    collection: {
      contracts: 'Projects',
      turnover: 'Annual turnover',
      registrations: 'Registrations',
      staff: 'Staff by discipline',
      experts: 'Key experts',
      certificates: 'Certificates',
      equipment: 'Equipment',
      conflict_sources: 'Possible conflicts of interest',
      languages: 'Languages',
      assignments: 'Past assignments',
      education: 'Education',
    },
    recordField: {
      ...profileRecordLabelsEn,
      languages: { language: 'Language', proficiency: 'Level' },
      assignments: {
        title: 'Assignment',
        client: 'Client',
        country: 'Country',
        sector: 'Sector',
        role: 'Role',
        start_year: 'Start year',
        end_year: 'End year',
        funded_by_ifi: 'Financed by an IFI',
      },
      education: {
        degree: 'Degree',
        field: 'Field of study',
        institution: 'Institution',
        year: 'Year awarded',
      },
    },
    expertTitle: 'Declared expert profile',
    expertDescription:
      'What the expert declares about themselves on the web; eligibility checks for individual assignments are computed from it. Only the expert changes it.',
    expertScalars: 'Qualifications and standing',
    scalarField: {
      ...profileScalarLabelsEn,
      academic_degree_level: 'Highest completed degree (0 none, 1 bachelor, 2 master, 3 doctorate)',
      professional_certification: 'Professional certification',
      nationality: 'Citizenship',
    },
  },
} as const;
