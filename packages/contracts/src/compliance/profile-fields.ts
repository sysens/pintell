import { ACADEMIC_DEGREE_LEVELS } from './profile-scales.js';
import type { ProfileScalarSpec } from './vendor-profile.js';

/**
 * Single declared values the editor offers, in editor order. Keys that match a
 * canonical requirement key (`annual_turnover_avg`, `not_debarred`) are what a
 * scalar node compares; the legal block feeds the system gates (country,
 * years in operation) and sanctions screening (every spelling of the name).
 */
export const PROFILE_SCALAR_FIELDS: readonly ProfileScalarSpec[] = [
  // A. Legal (company): who the firm is, in every spelling a list may use.
  { key: 'legal_name_latin', kind: 'text', appliesTo: 'company', section: 'legal', priority: 'P1' },
  {
    key: 'legal_name_cyrillic',
    kind: 'text',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'legal_name_english',
    kind: 'text',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P2',
  },
  { key: 'former_names', kind: 'texts', appliesTo: 'company', section: 'legal', priority: 'P1' },
  { key: 'name_aliases', kind: 'texts', appliesTo: 'company', section: 'legal', priority: 'P2' },
  {
    key: 'country_of_incorporation',
    kind: 'text',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  { key: 'date_established', kind: 'date', appliesTo: 'company', section: 'legal', priority: 'P1' },
  {
    key: 'registration_number',
    kind: 'text',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'ownership_type',
    kind: 'code',
    vocabulary: 'ownership_types',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'state_share_pct',
    kind: 'number',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'core_business',
    kind: 'codes',
    vocabulary: 'core_business_types',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'legal_registration',
    kind: 'boolean',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P1',
  },
  {
    key: 'local_presence',
    kind: 'boolean',
    appliesTo: 'company',
    section: 'legal',
    priority: 'P2',
  },
  // C. Financials beyond the yearly turnover rows.
  {
    key: 'annual_turnover_avg',
    kind: 'money',
    appliesTo: 'company',
    section: 'financials',
    // Computed from the yearly turnover rows; a value stored before them is still read.
    legacy: true,
  },
  {
    key: 'liquid_assets',
    kind: 'money',
    appliesTo: 'company',
    section: 'financials',
    priority: 'P2',
  },
  {
    key: 'bid_security',
    kind: 'money',
    appliesTo: 'company',
    section: 'financials',
    priority: 'P3',
  },
  {
    key: 'audited_financial_statements_years',
    kind: 'number',
    appliesTo: 'company',
    section: 'financials',
    legacy: true,
  },
  {
    key: 'fiscal_year_end',
    kind: 'text',
    appliesTo: 'company',
    section: 'financials',
    priority: 'P2',
  },
  /** A company's years in business (computed from `date_established`); an expert's years of practice. */
  {
    key: 'general_experience_years',
    kind: 'number',
    appliesTo: 'expert',
    section: 'other',
  },
  // E. Staff, as numbers only: no names, no CVs at the shortlist stage.
  { key: 'staff_total', kind: 'number', appliesTo: 'company', section: 'staff', priority: 'P1' },
  { key: 'staff_as_of', kind: 'date', appliesTo: 'company', section: 'staff', priority: 'P1' },
  // I. Languages the firm works and submits in.
  {
    key: 'working_languages',
    kind: 'codes',
    vocabulary: 'languages',
    appliesTo: 'company',
    section: 'languages',
    priority: 'P1',
  },
  // G. Integrity: the firm's own declaration; screening against bank lists is the system's.
  /** Not debarred or sanctioned by a development bank: firms and individuals alike. */
  {
    key: 'not_debarred',
    kind: 'boolean',
    appliesTo: 'both',
    section: 'integrity',
    priority: 'P1',
  },
  {
    key: 'no_ongoing_sanction_proceedings',
    kind: 'boolean',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P1',
  },
  /** Declares no conflict of interest with the client or other bidders. */
  {
    key: 'no_conflict_of_interest',
    kind: 'boolean',
    appliesTo: 'both',
    section: 'integrity',
    priority: 'P1',
  },
  {
    key: 'pending_litigation',
    kind: 'boolean',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P2',
  },
  {
    key: 'government_relationships_declared',
    kind: 'boolean',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P2',
  },
  {
    key: 'declaration_signed_by_role',
    kind: 'text',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P1',
  },
  {
    key: 'declaration_signed_at',
    kind: 'date',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P1',
  },
  // The expert's own record.
  /** Highest completed degree on the `ACADEMIC_DEGREE_LEVELS` scale (0–3). */
  {
    key: 'academic_degree_level',
    kind: 'number',
    appliesTo: 'expert',
    options: Object.values(ACADEMIC_DEGREE_LEVELS),
  },
  /** Holds a professional certification (PMP, chartered engineer, CPA…). */
  { key: 'professional_certification', kind: 'boolean', appliesTo: 'expert' },
  /** Citizenship: a national consultant's eligibility for the bank rests on it. */
  { key: 'nationality', kind: 'text', appliesTo: 'expert' },
  /** Holds a licence the profession requires to practise. */
  { key: 'professional_license', kind: 'boolean', appliesTo: 'expert' },
];

/**
 * Scalars a declaration settles: the firm's own word is what the tender asks
 * for (a signed statement), so no document is needed to count them verified.
 */
export const DECLARATION_SCALARS: ReadonlySet<string> = new Set([
  'not_debarred',
  'no_ongoing_sanction_proceedings',
  'no_conflict_of_interest',
  'pending_litigation',
  'government_relationships_declared',
  'local_presence',
]);
