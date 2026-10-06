/** The company editor's M3 sections (A–J): what each holds and why a tender asks for it. */
export const profileSectionsEn = {
  sections: {
    legend:
      'Required: most checks need it. Recommended: makes the checks noticeably more precise. Later: an extra benefit.',
    hint: {
      legal:
        'Who the firm is, in every spelling a list may use: checked against eligibility rules and the banks’ debarment lists.',
      registrations:
        'The bank and state portals you are registered with, and when you last checked each one.',
      financials:
        'Turnover by fiscal year and other figures, in the currency of your statements: Pintell converts them itself.',
      projects:
        'The most important section: almost every criterion is checked against one project record — sector, role, value, period and funder.',
      staff:
        'Numbers only, with the date they apply to: no names or CVs are needed at the shortlist stage.',
      certificates: 'Quality, environmental and safety management systems, with their validity.',
      integrity:
        'Your own declaration. Screening against the banks’ debarment lists is done by Pintell.',
      languages: 'The languages your firm works and submits documents in.',
      other: 'Further details some tenders ask for.',
    },
  },
  scalarHint: {
    former_names: 'One name per line: older projects are often recorded under an earlier name.',
    name_aliases: 'One per line: abbreviations and other spellings of the name.',
    country_of_incorporation: 'The country where the firm is legally incorporated.',
    state_share_pct: 'Only for a state-owned or mixed company.',
    bid_security:
      'The largest bid security (a bank guarantee or deposit) you can post for one tender. Tenders that ask for more show as not met.',
    fiscal_year_end: 'Month and day, for example 12-31.',
    staff_as_of: 'The date the staff numbers apply to.',
    declaration_signed_by_role: 'The signatory’s position only, for example Director.',
  },
} as const;

/** The company's record collections (merged into `collections`). */
export const companyCollectionsEn = {
  contracts: {
    title: 'Projects',
    hint: 'Every IFI-financed and major project of the last 10–15 years, one record each. Keep the consulting contract value and the total project value apart: tenders ask for either.',
  },
  turnover: {
    title: 'Annual turnover',
    hint: 'One row per fiscal year, ideally the last ten, in the currency of the statement.',
  },
  registrations: {
    title: 'Registrations',
    hint: 'One row per portal. ADB takes an expression of interest only through CMS.',
  },
  staff: {
    title: 'Staff by discipline',
    hint: 'How many specialists of each discipline the firm employs.',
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
  conflict_sources: {
    title: 'Possible conflicts of interest',
    hint: 'Projects where you prepared the terms of reference, feasibility study, design or bidding documents, or serve the same client in another role: a later tender on the same project may be closed to you.',
  },
} as const;
