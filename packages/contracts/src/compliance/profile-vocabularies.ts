/**
 * Controlled vocabularies of the company profile (M3 Notes, "Vocabularies").
 *
 * Codes are stable keys: extend by adding a code, never by renaming one, so a
 * stored profile and an extracted criterion keep meaning the same thing. Labels
 * live in the i18n catalogue (`enums.vocab.<vocabulary>.<code>`); free text is
 * never matched against a code — "suv ta'minoti", "водоснабжение" and "water
 * supply" are three spellings of `water_supply` only once someone picks it.
 */

/** Sectors and their subsectors: a criterion may name either level. */
export const PROFILE_SECTORS = {
  water_sanitation: [
    'water_supply',
    'sewerage',
    'water_treatment_plant',
    'wastewater_treatment_plant',
    'pumping_stations',
    'water_networks',
    'stormwater_drainage',
    'water_resources_management',
  ],
  transport: [
    'roads_highways',
    'rural_roads',
    'bridges',
    'tunnels',
    'railways',
    'urban_transport',
    'airports',
    'logistics_terminals',
    'road_safety',
  ],
  energy: [
    'thermal_generation',
    'hydropower',
    'solar',
    'wind',
    'transmission',
    'distribution',
    'energy_efficiency',
    'district_heating',
    'gas',
  ],
  urban_development: [
    'urban_infrastructure',
    'solid_waste',
    'housing',
    'public_buildings',
    'municipal_services',
  ],
  agriculture_irrigation: [
    'irrigation_drainage',
    'canals_pumping',
    'dams_reservoirs',
    'land_reclamation',
    'agri_value_chains',
  ],
  health: ['health_facilities', 'health_systems'],
  education: ['education_facilities', 'education_systems'],
  social_protection: ['social_services', 'social_infrastructure'],
  environment_climate: ['environmental_management', 'climate_adaptation', 'climate_mitigation'],
  disaster_risk: ['seismic_retrofit', 'flood_protection'],
  ict_digital: ['digital_infrastructure', 'e_government'],
  governance_public_sector: [
    'public_financial_management',
    'procurement_reform',
    'institutional_strengthening',
  ],
} as const;
export type ProfileSectorCode = keyof typeof PROFILE_SECTORS;
export type ProfileSubsectorCode = (typeof PROFILE_SECTORS)[ProfileSectorCode][number];

export const PROFILE_SECTOR_CODES = Object.keys(PROFILE_SECTORS) as ProfileSectorCode[];
export const PROFILE_SUBSECTOR_CODES: readonly ProfileSubsectorCode[] =
  PROFILE_SECTOR_CODES.flatMap((sector) => PROFILE_SECTORS[sector]);

/** The sector a subsector belongs to, for a criterion that names the sector only. */
export function sectorOfSubsector(code: string): ProfileSectorCode | null {
  return (
    PROFILE_SECTOR_CODES.find((sector) =>
      (PROFILE_SECTORS[sector] as readonly string[]).includes(code),
    ) ?? null
  );
}

export const SERVICES = [
  'project_management',
  'piu_support',
  'construction_supervision',
  'fidic_engineer',
  'detailed_design',
  'preliminary_design',
  'design_review',
  'feasibility_study',
  'pad_preparation_support',
  'tender_documents',
  'procurement_support',
  'esia',
  'es_monitoring',
  'resettlement_rap',
  'hse_management',
  'quality_assurance',
  'technical_audit',
  'road_safety_audit',
  'surveys_investigations',
  'cost_estimation',
  'financial_economic_analysis',
  'institutional_capacity',
  'training',
  'monitoring_evaluation',
  'commissioning',
  'dam_safety',
  'energy_audit',
  'policy_advisory',
] as const;

/** The firm's place on a contract; `lead` is derived from it (sole consultant or JV lead). */
export const FIRM_ROLES = ['sole_consultant', 'jv_lead', 'jv_member', 'sub_consultant'] as const;
export type FirmRole = (typeof FIRM_ROLES)[number];
export const LEAD_ROLES: readonly FirmRole[] = ['sole_consultant', 'jv_lead'];

export const ASSIGNMENT_STATUSES = ['completed', 'ongoing', 'suspended', 'terminated'] as const;

export const CLIENT_TYPES = [
  'piu',
  'ministry',
  'state_agency',
  'utility_soe',
  'local_government',
  'ifi_direct',
  'private',
  'ngo',
  'other',
] as const;

export const FUNDER_TYPES = [
  'ifi_mdb',
  'bilateral',
  'un_agency',
  'climate_fund',
  'government_budget',
  'private',
  'mixed',
] as const;

export const FUNDERS = [
  'WB',
  'ADB',
  'AIIB',
  'EBRD',
  'IsDB',
  'EIB',
  'NDB',
  'EDB',
  'OPEC_FUND',
  'AFD',
  'KFW',
  'JICA',
  'KEXIM_EDCF',
  'KOICA',
  'SFD',
  'KFAED',
  'ADFD',
  'GIZ',
  'EU',
  'GCF',
  'UNDP',
  'OTHER',
] as const;

export const CONTRACT_FORMS = [
  'fidic_red',
  'fidic_yellow',
  'fidic_silver',
  'fidic_mdb_pink',
  'fidic_green',
  'fidic_white',
  'national_form',
  'other',
  'not_applicable',
] as const;

export const OWNERSHIP_TYPES = [
  'private_domestic',
  'private_foreign',
  'state_100',
  'state_majority',
  'state_minority',
] as const;

export const CORE_BUSINESS_TYPES = [
  'consulting_engineering',
  'design_institute',
  'supervision',
  'management_consulting',
  'research_institute',
  'contractor_with_consulting',
  'other',
] as const;

export const STAFF_DISCIPLINES = [
  'civil_structural',
  'roads',
  'hydraulic_water',
  'mechanical',
  'electrical',
  'geotechnical',
  'surveying',
  'architecture',
  'environmental',
  'social_resettlement',
  'hse',
  'cost_quantity',
  'procurement_contracts',
  'finance_economics',
  'legal',
  'it_gis',
  'planning_scheduling',
  'quality',
  'other',
] as const;

export const CERTIFICATION_CODES = [
  'ISO_9001',
  'ISO_14001',
  'ISO_45001',
  'ISO_27001',
  'ISO_37001',
  'OTHER',
] as const;

/** Bank and state portals a firm registers with; ADB takes an EOI only through CMS. */
export const REGISTRATION_SYSTEMS = [
  'ADB_CMS',
  'EBRD_ECEPP',
  'UNGM',
  'WBG_EPROCURE',
  'AIIB',
  'ISDB',
  'UZ_XARID',
  'OTHER',
] as const;
export type RegistrationSystem = (typeof REGISTRATION_SYSTEMS)[number];

export const REGISTRATION_STATUSES = ['active', 'pending', 'not_registered', 'expired'] as const;

export const WORKING_LANGUAGES = [
  'en',
  'ru',
  'uz',
  'kk',
  'ky',
  'tg',
  'tr',
  'de',
  'fr',
  'zh',
  'ar',
] as const;

/** How a firm's earlier work may conflict with a tender (it wrote the ToR, it builds the works…). */
export const CONFLICT_RELATIONSHIPS = [
  'prepared_tor',
  'prepared_feasibility',
  'prepared_design',
  'prepared_bidding_docs',
  'current_contract_same_client',
  'contractor_on_same_project',
  'other',
] as const;

/** What an evidence document is; a contract and its completion certificate verify a project. */
export const EVIDENCE_TYPES = [
  'contract',
  'completion_certificate',
  'client_reference',
  'payment_proof',
  'bank_project_document',
  'award_notice_url',
  'registration_certificate',
  'charter',
  'financial_statement',
  'audit_report',
  'license',
  'certificate',
  'staff_summary',
  'declaration',
  'other',
] as const;
export type EvidenceType = (typeof EVIDENCE_TYPES)[number];
