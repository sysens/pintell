/**
 * Names of the company profile's fields, shared by the web editor
 * (`webProfile`) and the console's read-only card (`consoleOrganizations`):
 * the vendor and the operator read the same words for the same value. Not a
 * namespace of its own; both spread it into theirs.
 */
export const profileScalarLabelsEn = {
  legal_name_latin: 'Legal name in Latin script',
  legal_name_cyrillic: 'Legal name in Cyrillic script',
  legal_name_english: 'Name in English',
  former_names: 'Former names',
  name_aliases: 'Other spellings and abbreviations',
  country_of_incorporation: 'Country of incorporation',
  date_established: 'Date established',
  registration_number: 'Taxpayer (TIN) or registration number',
  ownership_type: 'Ownership',
  state_share_pct: 'State share, %',
  core_business: 'Core business',
  legal_registration: 'Legally registered',
  local_presence: 'Local presence (an office or a representative)',
  liquid_assets: 'Liquid assets or credit lines',
  bid_security: 'Largest bid security you can post',
  fiscal_year_end: 'Fiscal year end (MM-DD)',
  staff_total: 'Professional staff in total',
  staff_as_of: 'Staff numbers as of',
  working_languages: 'Working languages',
  not_debarred: 'Never debarred or sanctioned by a development bank',
  no_ongoing_sanction_proceedings: 'No ongoing investigation or sanction proceedings',
  no_conflict_of_interest: 'No conflict of interest with the client or other bidders',
  pending_litigation: 'Has pending litigation',
  government_relationships_declared:
    'Close business or family ties with the borrower’s procurement staff',
  declaration_signed_by_role: 'Declaration signed by (position)',
  declaration_signed_at: 'Declaration signed on',
} as const;

const evidence = 'Evidence documents';

/** Fields of the company's record collections, by entity. */
export const profileRecordLabelsEn = {
  contracts: {
    title: 'Project name (as in the contract)',
    contract_number: 'Contract number',
    client: 'Client',
    client_type: 'Client type',
    country: 'Country and region',
    status: 'Status',
    start_year: 'Start year',
    completed_year: 'Year completed',
    consulting_value: 'Consulting contract value',
    project_value: 'Total project value',
    firm_share_pct: 'Your firm’s share, %',
    firm_role: 'Your firm’s role',
    partners: 'Joint-venture partners',
    funded_by_ifi: 'Financed by an IFI',
    funder_type: 'Funder type',
    funders: 'Funders',
    bank_project_id: 'Bank project ID (P-code or loan number)',
    sector: 'Sector',
    subsectors: 'Subsectors',
    services: 'Services provided',
    contract_form: 'Contract form',
    description: 'Short description',
    successfully_completed: 'Completed successfully',
    framework: 'Framework or multi-year contract',
    value: 'Contract value (basis not stated)',
    evidence_ids: evidence,
  },
  turnover: {
    year: 'Fiscal year',
    total: 'Total turnover',
    consulting: 'Consulting revenue',
    audited: 'Audited',
    evidence_ids: evidence,
  },
  registrations: {
    system: 'Portal',
    status: 'Status',
    registration_id: 'Registration ID',
    checked_at: 'Last checked on',
    evidence_ids: evidence,
  },
  staff: { discipline: 'Discipline', count: 'Number of specialists' },
  experts: {
    name: 'Name',
    role: 'Role',
    years_experience: 'Years of experience',
    degree: 'Degree',
  },
  certificates: {
    code: 'Standard',
    name: 'Certificate',
    issuer: 'Issued by',
    issued_year: 'Year issued',
    valid_until_year: 'Valid until (year)',
    evidence_ids: evidence,
  },
  equipment: { name: 'Item', quantity: 'Quantity', owned: 'Owned (not leased)' },
  conflict_sources: {
    project_name: 'Project',
    bank_project_id: 'Bank project ID',
    client: 'Client',
    relationship: 'Your involvement',
  },
} as const;
