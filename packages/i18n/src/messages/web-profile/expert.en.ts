/** The expert account's profile editor: one person, not an organization. */
export const expertProfileEn = {
  expert: {
    meta: {
      title: 'Expert profile',
      description:
        'What you declare about yourself as an expert; every eligibility check is computed from it.',
      lead: 'Every eligibility check for individual assignments is computed from this profile. Leave a field empty when you do not know it: an empty field is a question, never a “no”.',
    },
    basics: {
      title: 'About you',
      name: 'Full name',
      nameRequired: 'Enter your full name.',
      kind: 'Account type',
      country: 'Country of residence',
      sectors: 'Sectors you work in (up to {max})',
      countries: 'Countries you have worked in or can work in (chosen: {count})',
    },
    scalars: {
      title: 'Qualifications and standing',
      hint: 'Declare only what your CV, diplomas and certificates can show.',
    },
    scalarField: {
      general_experience_years: 'Years of professional experience',
      not_debarred: 'Not debarred by any development bank',
      academic_degree_level: 'Highest completed degree',
      nationality: 'Citizenship',
      professional_certification: 'Holds a professional certification',
      professional_license: 'Holds a licence to practise',
      no_conflict_of_interest: 'No conflict of interest with the client',
    },
    degreeLevel: {
      none: 'No degree',
      bachelor: 'Bachelor’s',
      master: 'Master’s',
      doctorate: 'Doctorate (PhD)',
    },
    proficiency: { basic: 'Basic', working: 'Working', fluent: 'Fluent', native: 'Native' },
    certificatesHint: 'Professional certificates you hold, with the body that issued them.',
    consentBody:
      'What you enter here is stored for your account and used only to check tenders against it. Other users never see it. Operators may read it to resolve a support request.',
  },
} as const;

/** Record collections only an expert declares (merged into `collections`). */
export const expertCollectionsEn = {
  languages: {
    title: 'Languages',
    hint: 'Languages you can work in, with your level in each.',
  },
  assignments: {
    title: 'Past assignments',
    hint: 'Projects you worked on yourself: your role, the client, the years and whether an IFI financed them.',
  },
  education: {
    title: 'Education',
    hint: 'Degrees you hold, with the field of study and the institution.',
  },
} as const;

/** Fields of those records (merged into `recordField`). */
export const expertRecordFieldsEn = {
  languages: { language: 'Language', proficiency: 'Level' },
  assignments: {
    title: 'Assignment',
    client: 'Client',
    country: 'Country',
    sector: 'Sector',
    role: 'Your role',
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
} as const;
