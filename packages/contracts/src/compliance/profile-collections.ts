import { PROFILE_LANGUAGE_PROFICIENCIES } from './profile-scales.js';
import type {
  ProfileCollectionSpec,
  ProfileFieldKind,
  ProfileFieldSpec,
} from './vendor-profile.js';

function field(
  key: string,
  kind: ProfileFieldKind,
  extra: Omit<ProfileFieldSpec, 'key' | 'kind'> = {},
): ProfileFieldSpec {
  return { key, kind, ...extra };
}

const evidence = field('evidence_ids', 'evidence', { priority: 'P1' });

/**
 * Record collections the editor offers. Entity names are what `count`/`exists`
 * nodes use; a company's projects stay `contracts` (the name every stored tree
 * already uses) and carry the M3 assignment fields.
 */
export const PROFILE_COLLECTIONS: readonly ProfileCollectionSpec[] = [
  /**
   * D. A company's projects. Two value bases are kept apart and never merged:
   * the consulting contract and the whole project; `value` is the single
   * figure stored before them, its basis unknown. The role decides "as lead".
   */
  {
    entity: 'contracts',
    appliesTo: 'company',
    section: 'projects',
    priority: 'P1',
    fields: [
      field('title', 'text', { priority: 'P1' }),
      field('contract_number', 'text', { priority: 'P1' }),
      field('client', 'text', { priority: 'P1' }),
      field('client_type', 'code', { vocabulary: 'client_types', priority: 'P1' }),
      field('country', 'text', { priority: 'P1' }),
      field('status', 'code', { vocabulary: 'assignment_statuses', priority: 'P1' }),
      field('start_year', 'year', { priority: 'P1' }),
      field('completed_year', 'year', { priority: 'P1' }),
      field('consulting_value', 'money', { priority: 'P1' }),
      field('project_value', 'money', { priority: 'P1' }),
      field('firm_share_pct', 'number', { priority: 'P1' }),
      field('firm_role', 'code', { vocabulary: 'firm_roles', priority: 'P1' }),
      field('partners', 'texts', { priority: 'P1' }),
      field('funded_by_ifi', 'boolean', { priority: 'P1' }),
      field('funder_type', 'code', { vocabulary: 'funder_types', priority: 'P1' }),
      field('funders', 'codes', { vocabulary: 'funders', priority: 'P1' }),
      field('bank_project_id', 'text', { priority: 'P2' }),
      field('sector', 'code', { vocabulary: 'sectors', priority: 'P1' }),
      field('subsectors', 'codes', { vocabulary: 'subsectors', priority: 'P1' }),
      field('services', 'codes', { vocabulary: 'services', priority: 'P1' }),
      field('contract_form', 'code', { vocabulary: 'contract_forms', priority: 'P2' }),
      field('description', 'text', { priority: 'P1' }),
      field('successfully_completed', 'boolean', { priority: 'P2' }),
      field('framework', 'boolean', { priority: 'P2' }),
      field('value', 'money', { legacy: true }),
      evidence,
    ],
  },
  /** C. Turnover, one row per fiscal year: "in any year since 2016" is a row, not an average. */
  {
    entity: 'turnover',
    appliesTo: 'company',
    section: 'financials',
    priority: 'P1',
    fields: [
      field('year', 'year', { priority: 'P1' }),
      field('total', 'money', { priority: 'P1' }),
      field('consulting', 'money', { priority: 'P2' }),
      field('audited', 'boolean', { priority: 'P1' }),
      evidence,
    ],
  },
  /** B. Registration with bank and state portals; ADB takes an EOI only through CMS. */
  {
    entity: 'registrations',
    appliesTo: 'company',
    section: 'registrations',
    priority: 'P1',
    fields: [
      field('system', 'code', { vocabulary: 'registration_systems', priority: 'P1' }),
      field('status', 'code', { vocabulary: 'registration_statuses', priority: 'P1' }),
      field('registration_id', 'text', { priority: 'P2' }),
      field('checked_at', 'date', { priority: 'P1' }),
      field('evidence_ids', 'evidence', { priority: 'P2' }),
    ],
  },
  /** E. Staff by discipline, as numbers: no names at the shortlist stage. */
  {
    entity: 'staff',
    appliesTo: 'company',
    section: 'staff',
    priority: 'P2',
    fields: [
      field('discipline', 'code', { vocabulary: 'staff_disciplines', priority: 'P2' }),
      field('count', 'number', { priority: 'P2' }),
    ],
  },
  /** Individual key experts: kept for stored profiles; M3 asks for staff numbers instead. */
  {
    entity: 'experts',
    appliesTo: 'company',
    section: 'staff',
    legacy: true,
    fields: [
      field('name', 'text'),
      field('role', 'text'),
      field('years_experience', 'number'),
      field('degree', 'text'),
    ],
  },
  /** F. Certificates; the code is what a criterion compares, the name what a person reads. */
  {
    entity: 'certificates',
    appliesTo: 'both',
    section: 'certificates',
    priority: 'P2',
    fields: [
      field('code', 'code', { vocabulary: 'certifications', priority: 'P2' }),
      field('name', 'text'),
      field('issuer', 'text'),
      field('issued_year', 'year'),
      field('valid_until_year', 'year', { priority: 'P2' }),
      field('evidence_ids', 'evidence', { priority: 'P2' }),
    ],
  },
  {
    entity: 'equipment',
    appliesTo: 'company',
    section: 'other',
    priority: 'P3',
    fields: [field('name', 'text'), field('quantity', 'number'), field('owned', 'boolean')],
  },
  /** G. Work that may conflict with a tender: the firm wrote its ToR, designs, or bidding documents. */
  {
    entity: 'conflict_sources',
    appliesTo: 'company',
    section: 'integrity',
    priority: 'P1',
    fields: [
      field('project_name', 'text', { priority: 'P1' }),
      field('bank_project_id', 'text'),
      field('client', 'text'),
      field('relationship', 'code', { vocabulary: 'conflict_relationships', priority: 'P1' }),
    ],
  },
  /** An expert's working languages. */
  {
    entity: 'languages',
    appliesTo: 'expert',
    fields: [
      field('language', 'text'),
      field('proficiency', 'text', { options: PROFILE_LANGUAGE_PROFICIENCIES }),
    ],
  },
  /** An expert's own past assignments: the individual's counterpart of `contracts`. */
  {
    entity: 'assignments',
    appliesTo: 'expert',
    fields: [
      field('title', 'text'),
      field('client', 'text'),
      field('country', 'text'),
      field('sector', 'text'),
      field('role', 'text'),
      field('start_year', 'year'),
      field('end_year', 'year'),
      field('funded_by_ifi', 'boolean'),
    ],
  },
  /** An expert's degrees. */
  {
    entity: 'education',
    appliesTo: 'expert',
    fields: [
      field('degree', 'text'),
      field('field', 'text'),
      field('institution', 'text'),
      field('year', 'year'),
    ],
  },
];
